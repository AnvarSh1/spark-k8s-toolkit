import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Config } from '../config.js';

export function registerSecurityMiddleware(app: FastifyInstance, config: Config): void {
  const allowedHostSet = buildAllowedHosts(config);

  app.addHook('onRequest', async (request, reply) => {
    // Host header validation (DNS rebinding protection)
    // Skip for health — K8s probes send the pod IP as Host header
    const host = (request.headers.host ?? '').replace(/:\d+$/, '');
    if (host && !allowedHostSet.has(host) && request.url !== '/api/health') {
      return reply.status(421).send({ error: 'Misdirected request' });
    }

    // Bearer token authentication
    if (config.authToken && request.url.startsWith('/api/') && request.url !== '/api/health') {
      const auth = request.headers.authorization;
      if (!auth || !auth.startsWith('Bearer ')) {
        return reply.status(401).send({ error: 'Authentication required' });
      }
      const token = auth.slice(7);
      if (!constantTimeEqual(token, config.authToken)) {
        return reply.status(401).send({ error: 'Invalid token' });
      }
    }
  });
}

function buildAllowedHosts(config: Config): Set<string> {
  const hosts = new Set(['localhost', '127.0.0.1', '[::1]']);
  if (config.host !== '0.0.0.0' && config.host !== '::') {
    hosts.add(config.host);
  }
  if (config.allowedHosts) {
    for (const h of config.allowedHosts.split(',')) {
      const trimmed = h.trim();
      if (trimmed) hosts.add(trimmed);
    }
  }
  return hosts;
}

function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    timingSafeEqual(bufA, bufA);
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}
