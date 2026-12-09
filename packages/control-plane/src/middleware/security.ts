import { timingSafeEqual, randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Config } from '../config.js';

const COOKIE_NAME = 'tuyere_session';
const CSRF_HEADER = 'x-tuyere';
const COOKIE_MAX_AGE_S = 86400; // 24 hours

export function registerSecurityMiddleware(app: FastifyInstance, config: Config): void {
  const allowedHostSet = buildAllowedHosts(config);

  app.addHook('onRequest', async (request, reply) => {
    // Host header validation (DNS rebinding protection)
    // Skip for health — K8s probes send the pod IP as Host header
    const host = (request.headers.host ?? '').replace(/:\d+$/, '');
    if (host && !allowedHostSet.has(host) && request.url !== '/api/health') {
      return reply.status(421).send({ error: 'Misdirected request' });
    }

    // Auth not configured — skip
    if (!config.authToken) return;

    // Exempt endpoints
    if (request.url === '/api/health' || request.url === '/api/login' || request.url === '/api/logout') return;
    // Non-API routes (console static files) — skip
    if (!request.url.startsWith('/api/')) return;

    // Try bearer token first
    const auth = request.headers.authorization;
    if (auth?.startsWith('Bearer ')) {
      const token = auth.slice(7);
      if (constantTimeEqual(token, config.authToken)) return;
      return reply.status(401).send({ error: 'Invalid token' });
    }

    // Try session cookie
    const cookie = parseCookie(request.headers.cookie ?? '');
    const sessionToken = cookie[COOKIE_NAME];
    if (sessionToken && constantTimeEqual(sessionToken, config.authToken)) {
      // CSRF check: non-GET requests authenticated by cookie must include custom header
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        if (!request.headers[CSRF_HEADER] && !request.headers['x-tuyere']) {
          return reply.status(403).send({ error: 'Missing CSRF header (X-Tuyere)' });
        }
      }
      return;
    }

    return reply.status(401).send({ error: 'Authentication required' });
  });

  // POST /api/login — set HttpOnly session cookie
  app.post<{ Body: { token?: string } }>('/api/login', async (request, reply) => {
    if (!config.authToken) {
      return reply.status(200).send({ ok: true });
    }

    const body = request.body as { token?: string } | null;
    const token = body?.token;
    if (!token || !constantTimeEqual(token, config.authToken)) {
      return reply.status(401).send({ error: 'Invalid token' });
    }

    const secure = request.headers['x-forwarded-proto'] === 'https' || request.protocol === 'https';
    const cookieValue = `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${COOKIE_MAX_AGE_S}${secure ? '; Secure' : ''}`;
    reply.header('Set-Cookie', cookieValue);
    return { ok: true };
  });

  // POST /api/logout — clear session cookie
  app.post('/api/logout', async (_request, reply) => {
    reply.header('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
    return { ok: true };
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

function parseCookie(header: string): Record<string, string> {
  const cookies: Record<string, string> = {};
  for (const pair of header.split(';')) {
    const eq = pair.indexOf('=');
    if (eq > 0) {
      const key = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      cookies[key] = value;
    }
  }
  return cookies;
}
