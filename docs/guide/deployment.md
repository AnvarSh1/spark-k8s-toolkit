# Deployment

## Docker Image

The published image is available at:

```
ghcr.io/anvarsh1/tuyere:0.1.0
ghcr.io/anvarsh1/tuyere:latest
```

The image includes:
- Node.js runtime
- Spark 4.0.0 (for spark-submit)
- OpenJDK 17

The spark-submit version in the image should match the Spark version used in your job images. Set the `SPARK_VERSION` build arg to change it:

```bash
docker build -f packages/control-plane/Dockerfile \
  --build-arg SPARK_VERSION=3.5.0 \
  -t tuyere/control-plane:custom .
```

## Helm Chart

See the [Helm installation guide](/helm/) for full deployment instructions.

## Build Your Own Image

```bash
docker build -f packages/control-plane/Dockerfile -t tuyere/control-plane:latest .
helm install tuyere helm/tuyere \
  --set image.repository=tuyere/control-plane \
  --set image.tag=latest \
  --set image.pullPolicy=Never
```

## Integration Testing

The repo includes an automated integration test that:
1. Creates a kind cluster
2. Builds and loads images
3. Deploys with Helm
4. Tests all API endpoints (auth, CRUD, submit, kill, logs, SSE, Spark UI)
5. Tears down the cluster

```bash
./scripts/kind-integration-test.sh
```
