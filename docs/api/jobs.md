# Jobs API

## Create Job

```
POST /api/jobs
```

Creates a job definition. Does not submit it for execution.

**Request body:**

```json
{
  "name": "my-spark-job",
  "namespace": "spark-jobs",
  "image": "apache/spark:4.0.0",
  "mainClass": "org.apache.spark.examples.SparkPi",
  "mainApplicationFile": "local:///opt/spark/examples/jars/spark-examples_2.13-4.0.0.jar",
  "serviceAccount": "spark",
  "sparkVersion": "4.x",
  "jobType": "jvm",
  "config": {
    "spark.executor.cores": "4",
    "spark.executor.memory": "8g",
    "spark.executor.instances": "10"
  },
  "args": ["1000"]
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | yes | Job name (lowercase, alphanumeric, dots, hyphens, underscores) |
| `namespace` | string | yes | K8s namespace |
| `image` | string | yes | Container image |
| `mainClass` | string | no | Main class (JVM jobs) |
| `mainApplicationFile` | string | yes | Application file path (e.g., `local:///opt/app.jar`) |
| `serviceAccount` | string | no | K8s service account for the driver (default: `spark`) |
| `sparkVersion` | string | no | Linter rule set: `2.4`, `3.x`, or `4.x` (default: `3.x`) |
| `jobType` | string | no | `jvm`, `pyspark`, or `r` (default: `jvm`) |
| `config` | object | no | Spark config key-value pairs (keys must start with `spark.`) |
| `args` | string[] | no | Application arguments (max 64, each max 4096 chars, no control characters) |

**Response:** `201`

```json
{
  "id": "job_abc123",
  "name": "my-spark-job",
  "namespace": "spark-jobs",
  "created_at": "2026-12-09T15:00:00.000Z"
}
```

## List Jobs

```
GET /api/jobs
```

Returns all jobs, most recent first.

**Response:** `200`

```json
[
  {
    "id": "job_abc123",
    "name": "my-spark-job",
    "namespace": "spark-jobs",
    "image": "apache/spark:4.0.0",
    "created_at": "2026-12-09T15:00:00.000Z"
  }
]
```

## Get Job

```
GET /api/jobs/:id
```

Returns job details including config and args.

## List Runs

```
GET /api/jobs/:id/runs
```

Returns all runs for a job, most recent first.

## Submit Job {#submit-job}

```
POST /api/jobs/:id/submit
```

Submits the job for execution on Kubernetes. Creates a new run and invokes `spark-submit`.

**Optional body:**

```json
{
  "overrideErrors": true
}
```

Set `overrideErrors` to `true` to submit despite linter errors.

**Response:** `200`

```json
{
  "runId": "run_xyz789",
  "driverPod": "my-spark-job-driver-abc",
  "state": "SUBMITTING"
}
```

**Run states:** `SUBMITTING` → `PENDING` → `RUNNING` → `SUCCEEDED` | `FAILED` | `KILLED`

## Application Arguments

Arguments are passed as separate argv entries to the Spark application via `spawn()`. They are appended after the application file in the spark-submit command.

Shell metacharacters (`$`, `|`, `;`, `&&`) are safe — they are literal strings, not shell-expanded. Only control characters (which could cause terminal injection) are rejected.
