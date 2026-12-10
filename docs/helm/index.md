# Helm Chart

The Tuyere Helm chart deploys the control plane on Kubernetes with RBAC, authentication, persistence, and optional ingress.

## Prerequisites

- Kubernetes 1.24+
- Helm 3

## Quick Install

```bash
helm install tuyere oci://ghcr.io/anvarsh1/charts/tuyere --version 0.2.4 \
  --set sparkDriver.serviceAccount.create=true
```

## With Authentication

```bash
# Create a secret with your auth token
kubectl create secret generic tuyere-auth \
  --from-literal=token=$(openssl rand -hex 32)

# Install with auth enabled
helm install tuyere oci://ghcr.io/anvarsh1/charts/tuyere --version 0.2.4 \
  --set auth.existingSecret=tuyere-auth \
  --set sparkDriver.serviceAccount.create=true
```

## With Ingress

::: warning
Ingress requires `auth.existingSecret` to be set. The chart will fail to render if ingress is enabled without authentication — this prevents accidentally exposing an unauthenticated API.
:::

```bash
helm install tuyere oci://ghcr.io/anvarsh1/charts/tuyere --version 0.2.4 \
  --set auth.existingSecret=tuyere-auth \
  --set ingress.enabled=true \
  --set ingress.className=nginx \
  --set ingress.hosts[0].host=tuyere.example.com \
  --set ingress.hosts[0].paths[0].path=/ \
  --set ingress.hosts[0].paths[0].pathType=Prefix \
  --set config.allowedHosts=tuyere.example.com \
  --set sparkDriver.serviceAccount.create=true
```

## From Source (Development)

```bash
git clone https://github.com/AnvarSh1/tuyere.git && cd tuyere
helm install tuyere helm/tuyere \
  --set image.tag=dev \
  --set image.pullPolicy=Never \
  --set sparkDriver.serviceAccount.create=true
```

## Access

```bash
# Port-forward (recommended for local access)
kubectl port-forward svc/tuyere 8420:8420

# Then open http://localhost:8420
```

## Uninstall

```bash
helm uninstall tuyere
```

::: tip
The PVC for the SQLite database is not deleted on uninstall. Delete it manually if you want to remove all data:
```bash
kubectl delete pvc data-tuyere-0  # or whatever the PVC name is
```
:::

See [Values Reference](/helm/values) for all configurable options.
