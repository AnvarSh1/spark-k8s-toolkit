#!/usr/bin/env bash
set -euo pipefail

CLUSTER_NAME="${KIND_CLUSTER:-tuyere-test}"
IMAGE_TAG="${IMAGE_TAG:-test}"
NAMESPACE="${NAMESPACE:-default}"

cleanup() {
  echo "Cleaning up kind cluster $CLUSTER_NAME..."
  kind delete cluster --name "$CLUSTER_NAME" 2>/dev/null || true
}

trap cleanup EXIT

echo "=== Creating kind cluster ==="
kind create cluster --name "$CLUSTER_NAME" --wait 60s

echo "=== Building Docker image ==="
docker build -f packages/control-plane/Dockerfile -t "tuyere/control-plane:$IMAGE_TAG" .

echo "=== Loading image into kind ==="
kind load docker-image "tuyere/control-plane:$IMAGE_TAG" --name "$CLUSTER_NAME"

echo "=== Installing Helm chart ==="
helm install tuyere helm/tuyere \
  --namespace "$NAMESPACE" \
  --set image.tag="$IMAGE_TAG" \
  --set image.pullPolicy=Never \
  --set config.sparkSubmitPath=/usr/bin/false \
  --wait --timeout 120s

echo "=== Waiting for pod ready ==="
kubectl wait --for=condition=ready pod -l app.kubernetes.io/name=tuyere \
  --namespace "$NAMESPACE" --timeout=90s

echo "=== Port-forward ==="
kubectl port-forward svc/tuyere-tuyere 8420:8420 --namespace "$NAMESPACE" &
PF_PID=$!
sleep 3

echo "=== Health check ==="
HEALTH=$(curl -sf http://localhost:8420/api/health)
echo "Health: $HEALTH"

if echo "$HEALTH" | grep -q '"status":"ok"'; then
  echo "PASS: health check"
else
  echo "FAIL: health check"
  kill $PF_PID 2>/dev/null || true
  exit 1
fi

echo "=== Create job ==="
JOB=$(curl -sf -X POST http://localhost:8420/api/jobs \
  -H 'Content-Type: application/json' \
  -d '{"name":"test-job","mainClass":"org.example.Test","image":"spark:3.5.0","mainApplicationFile":"local:///app.jar"}')
echo "Job: $JOB"

JOB_ID=$(echo "$JOB" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
if [ -z "$JOB_ID" ]; then
  echo "FAIL: could not create job"
  kill $PF_PID 2>/dev/null || true
  exit 1
fi
echo "PASS: job created ($JOB_ID)"

echo "=== List jobs ==="
JOBS=$(curl -sf http://localhost:8420/api/jobs)
if echo "$JOBS" | grep -q "$JOB_ID"; then
  echo "PASS: job listed"
else
  echo "FAIL: job not in list"
  kill $PF_PID 2>/dev/null || true
  exit 1
fi

echo "=== Get job ==="
GOT=$(curl -sf "http://localhost:8420/api/jobs/$JOB_ID")
if echo "$GOT" | grep -q "test-job"; then
  echo "PASS: job retrieved"
else
  echo "FAIL: job not found"
  kill $PF_PID 2>/dev/null || true
  exit 1
fi

echo "=== Validate endpoint ==="
VALIDATE=$(curl -sf -X POST http://localhost:8420/api/validate \
  -H 'Content-Type: application/json' \
  -d '{"config":{"spark.executor.memory":"1g","spark.executor.cores":"4"}}')
if echo "$VALIDATE" | grep -q '"findings"'; then
  echo "PASS: validate works"
else
  echo "FAIL: validate broken"
  kill $PF_PID 2>/dev/null || true
  exit 1
fi

echo "=== Cluster nodes endpoint ==="
NODES=$(curl -sf http://localhost:8420/api/cluster/nodes)
if echo "$NODES" | grep -q '"name"'; then
  echo "PASS: cluster nodes returned"
else
  echo "FAIL: cluster nodes empty"
  kill $PF_PID 2>/dev/null || true
  exit 1
fi

echo "=== Template CRUD ==="
TPL=$(curl -sf -X POST http://localhost:8420/api/templates \
  -H 'Content-Type: application/json' \
  -d '{"name":"test-tpl","description":"Integration test","spec":"{\"image\":\"spark:3.5.0\"}","parameters":"[]"}')
TPL_ID=$(echo "$TPL" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
if [ -n "$TPL_ID" ]; then
  echo "PASS: template created ($TPL_ID)"
else
  echo "FAIL: template create"
  kill $PF_PID 2>/dev/null || true
  exit 1
fi

curl -sf -X DELETE "http://localhost:8420/api/templates/$TPL_ID" > /dev/null
echo "PASS: template deleted"

kill $PF_PID 2>/dev/null || true

echo ""
echo "=== ALL INTEGRATION TESTS PASSED ==="
