import type { FastifyInstance } from 'fastify';
import type { Repo } from '../db/repo.js';
import type { Config } from '../config.js';
import * as k8s from '@kubernetes/client-node';
import { Writable, Readable, PassThrough } from 'node:stream';

export function registerSparkUiProxy(app: FastifyInstance, repo: Repo, config: Config) {
  app.get<{ Params: { id: string }; Querystring: { path?: string } }>(
    '/api/runs/:id/spark-ui',
    async (request, reply) => {
      const run = repo.getRun(request.params.id);
      if (!run) return reply.status(404).send({ error: 'Run not found' });
      if (!run.driver_pod) return reply.status(400).send({ error: 'No driver pod' });
      if (!['RUNNING', 'PENDING'].includes(run.state)) {
        return reply.status(410).send({ error: `Run is ${run.state}, Spark UI unavailable` });
      }

      const job = repo.getJob(run.job_id);
      if (!job) return reply.status(404).send({ error: 'Job not found' });

      const subPath = request.query.path || '/';

      try {
        const body = await proxyRequest(config, job.namespace, run.driver_pod, 4040, subPath);
        const contentType = subPath.endsWith('.json') || subPath.startsWith('/api/')
          ? 'application/json' : 'text/html; charset=utf-8';
        reply.header('Content-Type', contentType);
        return reply.send(body);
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

      const job = repo.getJob(run.job_id);
      if (!job) return reply.status(404).send({ error: 'Job not found' });

      const sparkPath = '/api/v1/' + (request.params as Record<string, string>)['*'];

      try {
        const body = await proxyRequest(config, job.namespace, run.driver_pod, 4040, sparkPath);
        reply.header('Content-Type', 'application/json');
        return reply.send(body);
      } catch (err) {
        return reply.status(502).send({ error: `Spark UI API unreachable: ${err}` });
      }
    },
  );
}

async function proxyRequest(
  config: Config,
  namespace: string,
  podName: string,
  targetPort: number,
  path: string,
): Promise<string> {
  const kc = new k8s.KubeConfig();
  kc.loadFromDefault();
  if (config.kubeContext) kc.setCurrentContext(config.kubeContext);

  const pf = new k8s.PortForward(kc);

  const output = new PassThrough();
  const input = new PassThrough();

  const wsOrFactory = await pf.portForward(namespace, podName, [targetPort], output, null, input);

  return new Promise<string>((resolve, reject) => {
    const timeout = setTimeout(() => {
      input.destroy();
      output.destroy();
      reject(new Error('Spark UI request timed out'));
    }, 10000);

    const reqData = `GET ${path} HTTP/1.1\r\nHost: localhost:${targetPort}\r\nConnection: close\r\n\r\n`;
    input.write(reqData);

    let responseData = '';
    output.on('data', (chunk: Buffer) => {
      responseData += chunk.toString();
    });

    output.on('end', () => {
      clearTimeout(timeout);
      const bodyStart = responseData.indexOf('\r\n\r\n');
      const body = bodyStart >= 0 ? responseData.slice(bodyStart + 4) : responseData;
      input.destroy();
      closeWs(wsOrFactory);
      resolve(body);
    });

    output.on('error', (err) => {
      clearTimeout(timeout);
      input.destroy();
      closeWs(wsOrFactory);
      reject(err);
    });
  });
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
