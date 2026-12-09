# API Reference

The control plane exposes a REST API at the configured port (default `8420`).

## Base URL

```
http://localhost:8420/api
```

## Authentication

When `TUYERE_AUTH_TOKEN` is set, all API routes except `/api/health` require authentication.

**Bearer token:**
```
Authorization: Bearer <token>
```

**Cookie auth** (set via `POST /api/login`):
- GET requests: cookie only
- Non-GET requests: cookie + `X-Tuyere: 1` header (CSRF protection)

## Common Responses

| Status | Meaning |
|--------|---------|
| `200` | Success |
| `201` | Created |
| `400` | Validation error |
| `401` | Authentication required or invalid token |
| `403` | Missing CSRF header |
| `404` | Resource not found |
| `421` | Host header mismatch |
| `429` | Rate limited (login) |

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/health` | Health check (no auth) |
| `POST` | [`/api/login`](/api/jobs#authentication) | Cookie login |
| `POST` | [`/api/logout`](/api/jobs#authentication) | Cookie logout |
| `POST` | [`/api/jobs`](/api/jobs#create-job) | Create a job |
| `GET` | [`/api/jobs`](/api/jobs#list-jobs) | List all jobs |
| `GET` | [`/api/jobs/:id`](/api/jobs#get-job) | Get job details |
| `GET` | [`/api/jobs/:id/runs`](/api/jobs#list-runs) | List runs for a job |
| `POST` | [`/api/jobs/:id/submit`](/api/jobs#submit-job) | Submit a job for execution |
| `POST` | [`/api/runs/:id/kill`](/api/runs#kill-run) | Kill a running job |
| `GET` | [`/api/runs/:id/status`](/api/runs#run-status) | Get run status |
| `GET` | [`/api/runs/:id/events`](/api/runs#run-events) | SSE stream of run state changes |
| `GET` | [`/api/runs/:id/logs`](/api/runs#run-logs) | SSE stream of driver pod logs |
| `GET` | [`/api/runs/:id/spark-ui`](/api/runs#spark-ui) | Proxy to driver Spark UI |
| `GET` | [`/api/templates`](/api/templates#list) | List templates |
| `GET` | [`/api/templates/:id`](/api/templates#get) | Get template |
| `POST` | [`/api/templates`](/api/templates#create) | Create template |
| `PUT` | [`/api/templates/:id`](/api/templates#update) | Update template |
| `DELETE` | [`/api/templates/:id`](/api/templates#delete) | Delete template |
| `GET` | [`/api/schedules`](/api/schedules#list) | List schedules |
| `GET` | [`/api/schedules/:id`](/api/schedules#get) | Get schedule |
| `POST` | [`/api/schedules`](/api/schedules#create) | Create schedule |
| `PUT` | [`/api/schedules/:id`](/api/schedules#update) | Update schedule |
| `DELETE` | [`/api/schedules/:id`](/api/schedules#delete) | Delete schedule |
| `GET` | [`/api/cluster/nodes`](/api/cluster) | List cluster nodes |
| `POST` | [`/api/validate`](/api/validation) | Validate Spark config |
