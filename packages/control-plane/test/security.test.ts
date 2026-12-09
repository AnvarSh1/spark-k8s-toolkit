import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerSecurityMiddleware } from '../src/middleware/security.js';
import type { Config } from '../src/config.js';
import { validateProxyPath } from '../src/routes/spark-ui-proxy.js';

const TEST_TOKEN = 'test-secret-token-12345';
const baseConfig: Config = {
  port: 0,
  host: '127.0.0.1',
  dbPath: ':memory:',
  namespace: 'default',
  defaultServiceAccount: 'spark',
  sparkSubmitPath: 'spark-submit',
  logRetainLines: 10000,
  labelPrefix: 'tuyerelab.dev',
  authToken: TEST_TOKEN,
};

describe('validateProxyPath', () => {
  it('allows valid paths', () => {
    expect(validateProxyPath('/')).toBeNull();
    expect(validateProxyPath('/api/v1/applications')).toBeNull();
    expect(validateProxyPath('/jobs/')).toBeNull();
    expect(validateProxyPath('/api/v1/applications/app-123/stages')).toBeNull();
    expect(validateProxyPath('/static/main.css')).toBeNull();
  });

  it('rejects paths without leading slash', () => {
    expect(validateProxyPath('api/v1')).not.toBeNull();
    expect(validateProxyPath('')).not.toBeNull();
  });

  it('rejects CRLF injection', () => {
    expect(validateProxyPath('/\r\nHost: evil.com')).not.toBeNull();
    expect(validateProxyPath('/%0d%0aHost:%20evil.com')).toBeNull();
    expect(validateProxyPath('/test\r')).not.toBeNull();
    expect(validateProxyPath('/test\n')).not.toBeNull();
  });

  it('rejects raw CRLF bytes', () => {
    expect(validateProxyPath('/path\x0d\x0aInjection')).not.toBeNull();
  });

  it('rejects path traversal', () => {
    expect(validateProxyPath('/../etc/passwd')).not.toBeNull();
    expect(validateProxyPath('/api/../../secret')).not.toBeNull();
    expect(validateProxyPath('/..%2f..%2fetc%2fpasswd')).not.toBeNull();
  });

  it('rejects control characters', () => {
    expect(validateProxyPath('/test\x00')).not.toBeNull();
    expect(validateProxyPath('/test\x1b')).not.toBeNull();
    expect(validateProxyPath('/test\x7f')).not.toBeNull();
  });

  it('rejects too-long paths', () => {
    const longPath = '/' + 'a'.repeat(2048);
    expect(validateProxyPath(longPath)).not.toBeNull();
  });

  it('rejects protocol-relative paths', () => {
    expect(validateProxyPath('//evil.com/path')).not.toBeNull();
  });
});

describe('cookie auth', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = Fastify();
    registerSecurityMiddleware(app, baseConfig);
    app.get('/api/health', async () => ({ status: 'ok' }));
    app.get('/api/jobs', async () => []);
    app.post('/api/jobs', async () => ({ id: 'test' }));
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it('POST /api/login sets HttpOnly cookie on valid token', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/login',
      payload: { token: TEST_TOKEN },
    });
    expect(res.statusCode).toBe(200);
    const cookie = res.headers['set-cookie'] as string;
    expect(cookie).toContain('tuyere_session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
  });

  it('POST /api/login rejects wrong token', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/login',
      payload: { token: 'wrong' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('GET with cookie auth works', async () => {
    const res = await app.inject({
      method: 'GET', url: '/api/jobs',
      headers: { cookie: `tuyere_session=${TEST_TOKEN}` },
    });
    expect(res.statusCode).toBe(200);
  });

  it('POST with cookie requires CSRF header', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/jobs',
      headers: { cookie: `tuyere_session=${TEST_TOKEN}` },
      payload: {},
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toContain('CSRF');
  });

  it('POST with cookie + X-Tuyere header succeeds', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/jobs',
      headers: {
        cookie: `tuyere_session=${TEST_TOKEN}`,
        'x-tuyere': '1',
      },
      payload: {},
    });
    expect(res.statusCode).toBe(200);
  });

  it('POST with bearer token does not require CSRF header', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/jobs',
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
      payload: {},
    });
    expect(res.statusCode).toBe(200);
  });

  it('POST /api/logout clears cookie', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/logout',
    });
    expect(res.statusCode).toBe(200);
    const cookie = res.headers['set-cookie'] as string;
    expect(cookie).toContain('Max-Age=0');
  });

  it('/api/health requires no auth', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
  });

  it('/api/login itself requires no auth', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/login',
      payload: { token: 'wrong' },
    });
    // Should get 401 from the login handler, not from the middleware
    expect(res.statusCode).toBe(401);
    expect(res.json().error).toBe('Invalid token');
  });

  it('rejects cookie with wrong token', async () => {
    const res = await app.inject({
      method: 'GET', url: '/api/jobs',
      headers: { cookie: 'tuyere_session=wrong-token' },
    });
    expect(res.statusCode).toBe(401);
  });
});
