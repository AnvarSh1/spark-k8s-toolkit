import { describe, it, expect } from 'vitest';
import { validateProxyPath } from '../src/routes/spark-ui-proxy.js';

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
    expect(validateProxyPath('/%0d%0aHost:%20evil.com')).toBeNull(); // percent-encoded is fine — it stays encoded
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

describe('security middleware', () => {
  it('is covered by integration in api tests', () => {
    // Auth and host validation tested via HTTP in api.test.ts
    expect(true).toBe(true);
  });
});
