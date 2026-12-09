# RBAC

The Helm chart creates two sets of RBAC resources: one for the control plane, one for Spark drivers.

::: warning Source of truth
The Helm template [`helm/tuyere/templates/rbac.yaml`](https://github.com/AnvarSh1/tuyere/blob/main/helm/tuyere/templates/rbac.yaml) is the source of truth for all RBAC rules. This page must be updated whenever that template changes.
:::

## Control Plane

The control plane needs to manage pods (tracking, killing, log streaming, Spark UI proxy) and allow spark-submit to create services and configmaps via server-side apply.

**Role** (namespace-scoped):

| Resource | Verbs | Why |
|----------|-------|-----|
| pods | create, get, list, watch, delete, patch | Track driver pod state, kill runs, discover pods by label, spark-submit server-side apply |
| pods/log | get | Stream driver pod logs |
| pods/portforward | create | Spark UI reverse proxy |
| services | create, patch | spark-submit creates driver service (server-side apply = PATCH) |
| configmaps | create, patch | spark-submit creates configmaps (server-side apply = PATCH) |

**ClusterRole** (optional, `rbac.clusterNodes=true`):

| Resource | Verbs | Why |
|----------|-------|-----|
| nodes | get, list | Report allocatable resources for the calculator |

## Spark Driver

When `sparkDriver.serviceAccount.create=true`, a ServiceAccount and Role are created for Spark driver pods.

**Role** (namespace-scoped):

| Resource | Verbs | Why |
|----------|-------|-----|
| pods | create, get, list, watch, delete, patch | Driver creates and manages executor pods (server-side apply) |
| services | create, get, delete, patch | Driver creates service for executor communication |
| configmaps | create, get, delete, patch | Driver creates configmaps for configuration |

## Verifying RBAC

After deployment, verify the control plane can operate:

```bash
# Check control plane permissions
kubectl auth can-i list pods --as=system:serviceaccount:default:tuyere

# Check driver permissions
kubectl auth can-i create pods --as=system:serviceaccount:default:spark
```

## Custom RBAC

If `rbac.create=false`, create your own Role and RoleBinding. The minimum permissions are listed in the tables above. See [docs/VERIFY.md](https://github.com/AnvarSh1/tuyere/blob/main/docs/VERIFY.md#kubernetes-rbac) for sourcing on each permission.

::: tip
PersistentVolumeClaim permissions are not included by default. If your Spark jobs write shuffle data to PVCs, add PVC permissions to the driver Role manually.
:::
