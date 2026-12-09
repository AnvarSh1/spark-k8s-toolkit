# Values Reference

Full list of configurable Helm values with defaults.

## Image

| Key | Default | Description |
|-----|---------|-------------|
| `image.repository` | `ghcr.io/anvarsh1/tuyere` | Container image repository |
| `image.tag` | `""` (uses `appVersion`) | Image tag |
| `image.pullPolicy` | `IfNotPresent` | Pull policy |

## Service Account

| Key | Default | Description |
|-----|---------|-------------|
| `serviceAccount.create` | `true` | Create a ServiceAccount for the control plane |
| `serviceAccount.name` | `tuyere` | ServiceAccount name |
| `serviceAccount.annotations` | `{}` | Extra annotations |

## RBAC

| Key | Default | Description |
|-----|---------|-------------|
| `rbac.create` | `true` | Create Role/ClusterRole for the control plane |
| `rbac.clusterNodes` | `false` | Create a ClusterRole with node list permission |

The control plane Role grants:
- `get`, `list`, `watch`, `delete` on **pods**
- `get` on **pods/log**
- `create` on **pods/portforward**
- `create`, `patch` on **services** and **configmaps**

When `rbac.clusterNodes=true`, a ClusterRole adds `get`, `list` on **nodes**.

## Service

| Key | Default | Description |
|-----|---------|-------------|
| `service.type` | `ClusterIP` | Service type |
| `service.port` | `8420` | Service port |

## Ingress

| Key | Default | Description |
|-----|---------|-------------|
| `ingress.enabled` | `false` | Enable ingress (requires `auth.existingSecret`) |
| `ingress.className` | `""` | Ingress class name |
| `ingress.annotations` | `{}` | Ingress annotations |
| `ingress.hosts` | see below | Host and path configuration |
| `ingress.tls` | `[]` | TLS configuration |

Default host config:
```yaml
hosts:
  - host: tuyere.local
    paths:
      - path: /
        pathType: Prefix
```

## Authentication

| Key | Default | Description |
|-----|---------|-------------|
| `auth.existingSecret` | `""` | Name of Secret containing the auth token |
| `auth.secretKey` | `token` | Key within the Secret |

The Secret value is passed as `TUYERE_AUTH_TOKEN`. Minimum 24 characters.

## Control Plane Config

| Key | Default | Description |
|-----|---------|-------------|
| `config.port` | `8420` | Server port |
| `config.host` | `0.0.0.0` | Bind address |
| `config.namespace` | `default` | Default K8s namespace for Spark jobs |
| `config.sparkSubmitPath` | `/opt/spark/bin/spark-submit` | Path to spark-submit |
| `config.logRetainLines` | `10000` | Max log lines buffered per run |
| `config.labelPrefix` | `tuyerelab.dev` | Label prefix for pod labels |
| `config.allowedHosts` | `""` | Comma-separated extra Host header values |

## Persistence

| Key | Default | Description |
|-----|---------|-------------|
| `persistence.enabled` | `true` | Enable PVC for SQLite database |
| `persistence.size` | `1Gi` | PVC size |
| `persistence.storageClass` | `""` | Storage class (empty = cluster default) |
| `persistence.accessMode` | `ReadWriteOnce` | PVC access mode |

## Resources

| Key | Default | Description |
|-----|---------|-------------|
| `resources.requests.cpu` | `100m` | CPU request |
| `resources.requests.memory` | `128Mi` | Memory request |
| `resources.limits.cpu` | `500m` | CPU limit |
| `resources.limits.memory` | `512Mi` | Memory limit |

## Spark Driver

| Key | Default | Description |
|-----|---------|-------------|
| `sparkDriver.serviceAccount.create` | `false` | Create ServiceAccount + Role for Spark drivers |
| `sparkDriver.serviceAccount.name` | `spark` | Driver ServiceAccount name |

The driver Role grants:
- Full CRUD on **pods**, **services**, **configmaps**

## Scheduling

| Key | Default | Description |
|-----|---------|-------------|
| `nodeSelector` | `{}` | Node selector |
| `tolerations` | `[]` | Tolerations |
| `affinity` | `{}` | Affinity rules |
