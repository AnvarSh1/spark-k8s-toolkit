# Runs API

## Kill Run {#kill-run}

```
POST /api/runs/:id/kill
```

Kills a running job by deleting the driver pod. The run state transitions to `KILLED`.

**Response:** `200`

```json
{
  "state": "KILLED"
}
```

Returns `400` if the run is not in a killable state (`PENDING` or `RUNNING`).

## Run Status {#run-status}

```
GET /api/runs/:id/status
```

Returns the current state of a run.

**Response:** `200`

```json
{
  "id": "run_xyz789",
  "job_id": "job_abc123",
  "state": "RUNNING",
  "driver_pod": "my-spark-job-driver-abc",
  "started_at": "2026-12-09T15:01:00.000Z",
  "finished_at": null
}
```

## Run Events (SSE) {#run-events}

```
GET /api/runs/:id/events
```

Server-Sent Events stream of run state changes. Each event contains the new state:

```
data: {"state":"RUNNING","timestamp":"2026-12-09T15:01:00.000Z"}

data: {"state":"SUCCEEDED","timestamp":"2026-12-09T15:05:00.000Z"}
```

The connection stays open until the run reaches a terminal state (`SUCCEEDED`, `FAILED`, or `KILLED`).

::: tip
This endpoint works with cookie auth — no bearer token needed. This is why the console uses cookies instead of `sessionStorage`.
:::

## Run Logs (SSE) {#run-logs}

```
GET /api/runs/:id/logs
```

Server-Sent Events stream of driver pod logs. Each event is a log line:

```
data: {"line":"Pi is roughly 3.141592653589793","timestamp":"2026-12-09T15:04:59.000Z"}
```

Logs are buffered up to `TUYERE_LOG_RETAIN_LINES` (default 10,000). New connections receive the buffered history, then live updates.

## Spark UI Proxy {#spark-ui}

```
GET /api/runs/:id/spark-ui?path=/
```

Reverse-proxies into the driver pod's Spark UI (port 4040) via K8s port-forward. The `path` query parameter selects the Spark UI page.

Returns `410 Gone` if the driver pod no longer exists (run completed).

::: warning
The Spark UI is only accessible while the driver pod is running.
:::
