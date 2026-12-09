# Security

The control plane is designed for **single-user or small-team use** behind a firewall or port-forward. It is not a multi-tenant platform.

## Authentication

Set `TUYERE_AUTH_TOKEN` (minimum 24 characters) to require authentication on all API routes except `/api/health`.

### Bearer Token

API clients authenticate with a bearer token in the `Authorization` header:

```
Authorization: Bearer <token>
```

### Cookie Auth (Console)

The console authenticates via `POST /api/login`, which sets a `HttpOnly`, `SameSite=Strict` session cookie. The cookie is:

- **HttpOnly** — not accessible to JavaScript
- **SameSite=Strict** — not sent on cross-site requests
- **Secure** — set when the connection is HTTPS (via `X-Forwarded-Proto` or direct TLS)

This design allows EventSource (SSE log streaming) and Spark UI proxy to work with authentication, since neither API supports custom headers.

### CSRF Protection

Non-GET requests authenticated by cookie must include the `X-Tuyere` header (any value). This prevents cross-site request forgery — a malicious page can forge a cookie-authenticated POST, but it cannot set a custom header cross-origin.

Bearer token requests do not require the CSRF header.

### Rate Limiting

Failed login attempts are rate-limited to 10 per minute per IP address. After exceeding the limit, the server responds with `429 Too Many Requests` and a `Retry-After` header. A successful login resets the counter.

## Host Header Validation

The control plane validates the `Host` header on every request to prevent DNS rebinding attacks. Requests with an unrecognized host are rejected with `421 Misdirected Request`.

Always-allowed hosts:
- `localhost`
- `127.0.0.1`
- `[::1]`

Add extra hosts (ingress hostnames, in-cluster DNS) via `TUYERE_ALLOWED_HOSTS`:

```
TUYERE_ALLOWED_HOSTS=tuyere.example.com,tuyere.default.svc.cluster.local
```

## Recommended Access Patterns

| Access method | When to use |
|---------------|------------|
| `kubectl port-forward` | Local development, single-user access |
| Ingress + auth token | Small team, internal network |
| OAuth2 proxy + ingress | Remote access, SSO integration |

::: warning
Do not expose the control plane directly to the internet without an authentication layer.
:::

## Spark UI Proxy

The `/api/runs/:id/spark-ui` endpoint reverse-proxies into the driver pod's Spark UI via K8s port-forward. Proxy paths are validated to prevent:

- Path traversal (`/../`)
- CRLF injection
- Control characters
- Protocol-relative paths (`//evil.com`)

Paths are limited to 2048 characters.
