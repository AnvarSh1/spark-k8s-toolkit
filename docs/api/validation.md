# Validation API

## Validate Config

```
POST /api/validate
```

Lints Spark configuration using the same version-aware rules as the calculator.

**Request body:**

```json
{
  "config": {
    "spark.executor.cores": "8",
    "spark.executor.memory": "16g",
    "spark.executor.instances": "1",
    "spark.dynamicAllocation.enabled": "true"
  },
  "sparkVersion": "3.x",
  "jobType": "pyspark"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `config` | object | yes | Spark config key-value pairs |
| `sparkVersion` | string | no | Linter rule set: `2.4`, `3.x`, or `4.x` (default: `3.x`) |
| `jobType` | string | no | `jvm`, `pyspark`, or `r` (default: `jvm`) |

**Response:** `200`

```json
{
  "findings": [
    {
      "severity": "warning",
      "message": "Executor cores set to 8. Rule of thumb: values above 5 increase GC pressure.",
      "property": "spark.executor.cores",
      "fix": {
        "property": "spark.executor.cores",
        "value": "4"
      }
    },
    {
      "severity": "error",
      "message": "Dynamic allocation enabled without shuffle tracking.",
      "property": "spark.dynamicAllocation.enabled",
      "fix": {
        "property": "spark.dynamicAllocation.shuffleTracking.enabled",
        "value": "true"
      }
    }
  ],
  "summary": {
    "errors": 1,
    "warnings": 1,
    "infos": 0
  }
}
```

Each finding may include a `fix` object with the suggested property and value. The console UI renders "Apply fix" buttons for these.

See [Linter Rules](/guide/linter-rules) for the full rule catalog.
