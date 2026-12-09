# Authentication API

## Login {#login}

```
POST /api/login
```

Authenticates with the server and receives a session cookie. No auth middleware required on this endpoint.

**Request body:**

```json
{
  "token": "<your TUYERE_AUTH_TOKEN value>"
}
```

**Success response:** `200`

```json
{
  "ok": true
}
```

The response includes a `Set-Cookie` header:

```
Set-Cookie: tuyere_session=<token>; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400
```

Cookie attributes:
- **HttpOnly** — not accessible to JavaScript (XSS protection)
- **SameSite=Strict** — not sent on cross-site requests
- **Secure** — added when the connection is HTTPS (via `X-Forwarded-Proto` or direct TLS)
- **Max-Age=86400** — 24-hour session

**Error responses:**

| Status | Body | Condition |
|--------|------|-----------|
| `401` | `{"error": "Invalid token"}` | Wrong or missing token |
| `429` | `{"error": "Too many login attempts"}` | 10+ failed attempts in 60 seconds from this IP |

The `429` response includes a `Retry-After` header with seconds until the rate limit window resets.

**When auth is not configured** (`TUYERE_AUTH_TOKEN` not set), login always returns `200` with `{"ok": true}` and no cookie.

## Logout {#logout}

```
POST /api/logout
```

Clears the session cookie. No auth middleware required.

**Response:** `200`

```json
{
  "ok": true
}
```

The response includes a `Set-Cookie` header with `Max-Age=0` to clear the cookie.

## CSRF Protection {#csrf}

Non-GET requests authenticated by cookie must include the `X-Tuyere` header (any value):

```
X-Tuyere: 1
```

Without this header, cookie-authenticated POST/PUT/DELETE requests receive:

```json
{
  "error": "Missing CSRF header (X-Tuyere)"
}
```

**Status:** `403`

This prevents cross-site request forgery — a malicious page can forge a cookie-authenticated POST, but it cannot set a custom header cross-origin.

Bearer token requests (`Authorization: Bearer <token>`) do not require the CSRF header.

## Usage Examples

### Login and use cookie

```bash
# Login — save the cookie
curl -c cookies.txt -X POST http://localhost:8420/api/login \
  -H 'Content-Type: application/json' \
  -d '{"token": "your-token-here"}'

# GET request — cookie sent automatically
curl -b cookies.txt http://localhost:8420/api/jobs

# POST request — cookie + CSRF header
curl -b cookies.txt -X POST http://localhost:8420/api/jobs/job123/submit \
  -H 'X-Tuyere: 1'

# SSE events — cookie sent automatically (no custom headers needed)
curl -b cookies.txt -N http://localhost:8420/api/runs/run123/events
```

### Bearer token (API clients)

```bash
curl -H 'Authorization: Bearer your-token-here' \
  http://localhost:8420/api/jobs
```
