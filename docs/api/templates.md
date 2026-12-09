# Templates API

Templates are reusable job specs with parameterized placeholders.

## List Templates {#list}

```
GET /api/templates
```

Returns all templates.

## Get Template {#get}

```
GET /api/templates/:id
```

## Create Template {#create}

```
POST /api/templates
```

**Request body:**

```json
{
  "name": "daily-etl",
  "description": "Daily ETL job template",
  "spec": "{\"name\":\"etl-{{date}}\",\"namespace\":\"spark-jobs\",\"image\":\"my-app:latest\",\"mainClass\":\"com.example.ETL\",\"mainApplicationFile\":\"local:///opt/app.jar\",\"config\":{\"spark.executor.instances\":\"{{executors}}\"}}",
  "parameters": "[{\"name\":\"date\",\"default\":\"2026-01-01\"},{\"name\":\"executors\",\"default\":\"10\"}]"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | yes | Template name |
| `description` | string | no | Description |
| `spec` | string (JSON) | yes | Job spec with `{{param}}` placeholders |
| `parameters` | string (JSON) | yes | Array of parameter definitions |

## Update Template {#update}

```
PUT /api/templates/:id
```

All fields are optional — only provided fields are updated.

## Delete Template {#delete}

```
DELETE /api/templates/:id
```
