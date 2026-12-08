import type { FastifyInstance } from 'fastify';
import type { Repo } from '../db/repo.js';
import type { Config } from '../config.js';
import * as k8s from '@kubernetes/client-node';
import { PassThrough } from 'node:stream';

const MAX_PATH_LENGTH = 2048;
const SAFE_PATH = /^\/[a-zA-Z0-9\-._~:/?#[\]@!$&'()*+,;=%]*$/;
const MAX_RESPONSE_SIZE = 10 * 1024 * 1024; // 10 MiB
const PROXY_TIMEOUT_MS = 15000;

function validateProxyPath(path: string): string | null {
  if (!path.startsWith('/')) return 'Path must start with /';
  if (path.length > MAX_PATH_LENGTH) return 'Path too long';
  if (path.includes('\r') || path.includes('\n')) return 'Path contains CR/LF';
  if (path.includes('\0')) return 'Path contains null byte';
  if (/[\x00-\x1f\x7f]/.test(path)) return 'Path contains control characters';
  if (path.includes('..')) return 'Path traversal not allowed';
  if (/^\/\//.test(path)) return 'Protocol-relative paths not allowed';
  if (!SAFE_PATH.test(path)) return 'Path contains invalid characters';
  return null;
}

export function registerSparkUiProxy(app: FastifyInstance, repo: Repo, config: Config) {
  app.get<{ Params: { id: string }; Querystring: { path?: string } }>(
    '/api/runs/:id/spark-ui',
    async (request, reply) => {
      const run = repo.getRun(request.params.id);
      if (!run) return reply.status(404).send({ error: 'Run not found' });
      if (!run.driver_pod) return reply.status(400).send({ error: 'No driver pod' });
      if (run.state !== 'RUNNING') {
        return reply.status(410).send({ error: `Run is ${run.state}, Spark UI unavailable` });
      }

      const job = repo.getJob(run.job_id);
      if (!job) return reply.status(404).send({ error: 'Job not found' });

      const subPath = request.query.path || '/';
      const pathError = validateProxyPath(subPath);
      if (pathError) return reply.status(400).send({ error: pathError });

      try {
        const result = await proxyRequest(config, job.namespace, run.driver_pod, 4040, subPath);
        reply.status(result.statusCode);
        reply.header('Content-Type', result.contentType);
        return reply.send(result.body);
      } catch (err) {
        return reply.status(502).send({ error: `Spark UI unreachable: ${err}` });
      }
    },
  );

  app.get<{ Params: { id: string } }>(
    '/api/runs/:id/spark-ui/api/v1/*',
    async (request, reply) => {
      const run = repo.getRun(request.params.id);
      if (!run?.driver_pod) return reply.status(404).send({ error: 'Run or pod not found' });
      if (run.state !== 'RUNNING') {
        return reply.status(410).send({ error: `Run is ${run.state}, Spark UI unavailable` });
      }

      const job = repo.getJob(run.job_id);
      if (!job) return reply.status(404).send({ error: 'Job not found' });

      const sparkPath = '/api/v1/' + (request.params as Record<string, string>)['*'];
      const pathError = validateProxyPath(sparkPath);
      if (pathError) return reply.status(400).send({ error: pathError });

      try {
        const result = await proxyRequest(config, job.namespace, run.driver_pod, 4040, sparkPath);
        reply.status(result.statusCode);
        reply.header('Content-Type', 'application/json');
        return reply.send(result.body);
      } catch (err) {
        return reply.status(502).send({ error: `Spark UI API unreachable: ${err}` });
      }
    },
  );
}

interface ProxyResult {
  statusCode: number;
  contentType: string;
  body: Buffer;
}

async function proxyRequest(
  config: Config,
  namespace: string,
  podName: string,
  targetPort: number,
  path: string,
): Promise<ProxyResult> {
  const kc = new k8s.KubeConfig();
  kc.loadFromDefault();
  if (config.kubeContext) kc.setCurrentContext(config.kubeContext);

  const pf = new k8s.PortForward(kc);

  const output = new PassThrough();
  const input = new PassThrough();

  const wsOrFactory = await pf.portForward(namespace, podName, [targetPort], output, null, input);

  return new Promise<ProxyResult>((resolve, reject) => {
    const timeout = setTimeout(() => {
      input.destroy();
      output.destroy();
      closeWs(wsOrFactory);
      reject(new Error('Spark UI request timed out'));
    }, PROXY_TIMEOUT_MS);

    const reqData = `GET ${path} HTTP/1.1\r\nHost: localhost:${targetPort}\r\nConnection: close\r\nAccept: */*\r\n\r\n`;
    input.write(reqData);

    const chunks: Buffer[] = [];
    let totalSize = 0;

    output.on('data', (chunk: Buffer) => {
      totalSize += chunk.length;
      if (totalSize > MAX_RESPONSE_SIZE) {
        clearTimeout(timeout);
        input.destroy();
        output.destroy();
        closeWs(wsOrFactory);
        reject(new Error('Response too large'));
        return;
      }
      chunks.push(chunk);
    });

    output.on('end', () => {
      clearTimeout(timeout);
      input.destroy();
      closeWs(wsOrFactory);

      const raw = Buffer.concat(chunks);
      const headerEnd = raw.indexOf('\r\n\r\n');
      if (headerEnd < 0) {
        resolve({ statusCode: 200, contentType: 'application/octet-stream', body: raw });
        return;
      }

      const headerStr = raw.subarray(0, headerEnd).toString();
      const body = raw.subarray(headerEnd + 4);

      const statusMatch = headerStr.match(/^HTTP\/\d\.\d (\d{3})/);
      const statusCode = statusMatch ? parseInt(statusMatch[1], 10) : 200;

      const ctMatch = headerStr.match(/^content-type:\s*(.+)$/im);
      const contentType = ctMatch ? ctMatch[1].trim() : 'text/html; charset=utf-8';

      // Handle chunked transfer encoding
      const isChunked = /^transfer-encoding:\s*chunked$/im.test(headerStr);
      const decoded = isChunked ? decodeChunked(body) : body;

      resolve({ statusCode, contentType, body: decoded });
    });

    output.on('error', (err) => {
      clearTimeout(timeout);
      input.destroy();
      closeWs(wsOrFactory);
      reject(err);
    });
  });
}

function decodeChunked(data: Buffer): Buffer {
  const chunks: Buffer[] = [];
  let offset = 0;

  while (offset < data.length) {
    const lineEnd = data.indexOf('\r\n', offset);
    if (lineEnd < 0) break;

    const sizeStr = data.subarray(offset, lineEnd).toString().trim();
    const chunkSize = parseInt(sizeStr, 16);
    if (isNaN(chunkSize) || chunkSize === 0) break;

    const chunkStart = lineEnd + 2;
    const chunkEnd = chunkStart + chunkSize;
    if (chunkEnd > data.length) break;

    chunks.push(data.subarray(chunkStart, chunkEnd));
    offset = chunkEnd + 2; // skip trailing \r\n
  }

  return Buffer.concat(chunks);
}

function closeWs(wsOrFactory: unknown): void {
  try {
    if (wsOrFactory && typeof wsOrFactory === 'object' && 'close' in wsOrFactory) {
      (wsOrFactory as { close(): void }).close();
    } else if (typeof wsOrFactory === 'function') {
      const ws = (wsOrFactory as () => unknown)();
      if (ws && typeof ws === 'object' && 'close' in ws) {
        (ws as { close(): void }).close();
      }
    }
  } catch {
    // already closed
  }
}

export { validateProxyPath };
