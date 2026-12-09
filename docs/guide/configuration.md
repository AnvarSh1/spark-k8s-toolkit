# Configuration

The control plane is configured via environment variables. All are optional.

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `TUYERE_PORT` | `8420` | Server port |
| `TUYERE_HOST` | `127.0.0.1` | Bind address. Set to `0.0.0.0` for container deployments |
| `TUYERE_DB_PATH` | `./tuyere.db` | SQLite database path |
| `TUYERE_NAMESPACE` | `default` | Default K8s namespace for Spark jobs |
| `TUYERE_KUBE_CONTEXT` | _(current context)_ | Kubeconfig context to use |
| `TUYERE_DEFAULT_IMAGE` | _(none)_ | Default container image for new jobs |
| `TUYERE_SERVICE_ACCOUNT` | `spark` | Default service account for Spark drivers |
| `TUYERE_SPARK_SUBMIT_PATH` | `spark-submit` | Path to spark-submit binary |
| `TUYERE_LOG_RETAIN_LINES` | `10000` | Max log lines to buffer per run |
| `TUYERE_LABEL_PREFIX` | `tuyerelab.dev` | Label prefix for driver/executor pod labels |
| `TUYERE_AUTH_TOKEN` | _(none)_ | Bearer token for API authentication (minimum 24 characters) |
| `TUYERE_ALLOWED_HOSTS` | _(none)_ | Comma-separated extra hostnames for Host header validation |

## Kubernetes Auth

The control plane connects to Kubernetes via:

1. **In-cluster** (when deployed as a pod) — uses the mounted service account token at `/var/run/secrets/kubernetes.io/serviceaccount/`
2. **Kubeconfig** (local development) — uses the current context, or the one set by `TUYERE_KUBE_CONTEXT`

## Database

SQLite is used for job, run, template, and schedule storage. The database is created automatically on first start. Migrations run at startup (e.g., adding the `args` column).

For persistent storage in Kubernetes, the Helm chart creates a PVC mounted at the database path. See [Helm values](/helm/values) for persistence options.
