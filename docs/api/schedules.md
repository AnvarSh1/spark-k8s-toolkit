# Schedules API

Schedules run jobs on a cron-based cadence with configurable concurrency policies.

## List Schedules {#list}

```
GET /api/schedules
```

## Get Schedule {#get}

```
GET /api/schedules/:id
```

## Create Schedule {#create}

```
POST /api/schedules
```

**Request body:**

```json
{
  "job_id": "job_abc123",
  "cron": "0 2 * * *",
  "concurrency_policy": "skip",
  "enabled": true
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `job_id` | string | yes | Job to schedule |
| `cron` | string | yes | Cron expression (5-field) |
| `concurrency_policy` | string | no | `allow`, `skip`, or `replace` (default: `allow`) |
| `enabled` | boolean | no | Whether the schedule is active (default: `true`) |

### Concurrency Policies

| Policy | Behavior |
|--------|----------|
| `allow` | Start a new run even if the previous one is still running |
| `skip` | Skip this trigger if the previous run is still active |
| `replace` | Kill the running instance and start a new one |

## Update Schedule {#update}

```
PUT /api/schedules/:id
```

All fields are optional.

## Delete Schedule {#delete}

```
DELETE /api/schedules/:id
```
