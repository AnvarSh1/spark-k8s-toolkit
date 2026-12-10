#!/usr/bin/env bash
set -euo pipefail

CLUSTER_NAME="${KIND_CLUSTER:-tuyere-test}"
IMAGE_TAG="${IMAGE_TAG:-test}"
NAMESPACE="${NAMESPACE:-default}"
SPARK_IMAGE="${SPARK_IMAGE:-apache/spark:4.0.0}"
API="http://localhost:8420"
AUTH_TOKEN="$(openssl rand -hex 32)"
AUTH_HEADER="Authorization: Bearer $AUTH_TOKEN"
PF_PID=""

cleanup() {
  echo ""
  echo "=== Cleanup ==="
  if [ -n "$PF_PID" ]; then
    kill "$PF_PID" 2>/dev/null || true
  fi
  echo "Deleting kind cluster $CLUSTER_NAME..."
  kind delete cluster --name "$CLUSTER_NAME" 2>/dev/null || true
}

debug_info() {
  echo ""
  echo "=== DEBUG: pod descriptions ==="
  kubectl get pods --namespace "$NAMESPACE" -o wide 2>&1 || true
  echo ""
  echo "=== DEBUG: control-plane logs ==="
  kubectl logs -l app.kubernetes.io/name=tuyere --namespace "$NAMESPACE" --tail=50 2>&1 || true
  echo ""
  echo "=== DEBUG: driver pod logs ==="
  kubectl logs -l spark-role=driver --namespace "$NAMESPACE" --tail=50 2>&1 || true
  echo ""
  echo "=== DEBUG: pod events ==="
  kubectl get events --namespace "$NAMESPACE" --sort-by=.metadata.creationTimestamp 2>&1 | tail -30 || true
}

fail() {
  echo "FAIL: $1"
  debug_info
  exit 1
}

trap cleanup EXIT

echo "=== Creating kind cluster ==="
kind create cluster --name "$CLUSTER_NAME" --wait 60s

echo "=== Building Docker image ==="
docker build -f packages/control-plane/Dockerfile -t "tuyere/control-plane:$IMAGE_TAG" .

echo "=== Loading images into kind ==="
kind load docker-image "tuyere/control-plane:$IMAGE_TAG" --name "$CLUSTER_NAME"

echo "=== Pulling and loading Spark image ==="
docker pull --platform linux/amd64 "$SPARK_IMAGE" || true
docker save "$SPARK_IMAGE" -o /tmp/spark-image.tar
docker exec -i "$CLUSTER_NAME-control-plane" ctr --namespace=k8s.io images import --digests --snapshotter=overlayfs - < /tmp/spark-image.tar
rm -f /tmp/spark-image.tar

echo "=== Creating auth secret ==="
kubectl create secret generic tuyere-auth \
  --namespace "$NAMESPACE" \
  --from-literal=token="$AUTH_TOKEN"

echo "=== Installing Helm chart ==="
helm install tuyere helm/tuyere \
  --namespace "$NAMESPACE" \
  --set image.repository=tuyere/control-plane \
  --set image.tag="$IMAGE_TAG" \
  --set image.pullPolicy=Never \
  --set rbac.clusterNodes=true \
  --set auth.existingSecret=tuyere-auth \
  --set sparkDriver.serviceAccount.create=true \
  --set sparkDriver.serviceAccount.name=spark \
  --wait --timeout 180s || { debug_info; exit 1; }

echo "=== Waiting for pod ready ==="
kubectl wait --for=condition=ready pod -l app.kubernetes.io/name=tuyere \
  --namespace "$NAMESPACE" --timeout=90s

echo "=== Port-forward ==="
kubectl port-forward svc/tuyere 8420:8420 --namespace "$NAMESPACE" &
PF_PID=$!
sleep 3

# --- Basic API tests ---

echo "=== Health check (no auth required) ==="
HEALTH=$(curl -sf "$API/api/health")
echo "$HEALTH" | grep -q '"status":"ok"' || fail "health check"
echo "PASS: health check"

echo "=== Auth rejection ==="
UNAUTH_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$API/api/jobs")
[ "$UNAUTH_CODE" = "401" ] || fail "unauthenticated request should return 401 (got $UNAUTH_CODE)"
echo "PASS: unauthenticated request rejected (401)"

echo "=== Cookie login ==="
COOKIE_JAR=$(mktemp)
LOGIN_CODE=$(curl -s -o /dev/null -w "%{http_code}" -c "$COOKIE_JAR" \
  -X POST "$API/api/login" -H 'Content-Type: application/json' \
  -d "{\"token\": \"$AUTH_TOKEN\"}")
[ "$LOGIN_CODE" = "200" ] || fail "login should return 200 (got $LOGIN_CODE)"
# Verify cookie works for GET (no CSRF needed)
COOKIE_GET_CODE=$(curl -s -o /dev/null -w "%{http_code}" -b "$COOKIE_JAR" "$API/api/jobs")
[ "$COOKIE_GET_CODE" = "200" ] || fail "cookie GET should return 200 (got $COOKIE_GET_CODE)"
# Verify CSRF check on POST with cookie (no X-Tuyere header)
CSRF_CODE=$(curl -s -o /dev/null -w "%{http_code}" -b "$COOKIE_JAR" \
  -X POST "$API/api/validate" -H 'Content-Type: application/json' \
  -d '{"config":{}}')
[ "$CSRF_CODE" = "403" ] || fail "POST with cookie but no CSRF header should return 403 (got $CSRF_CODE)"
# Verify CSRF check passes with X-Tuyere header
CSRF_OK_CODE=$(curl -s -o /dev/null -w "%{http_code}" -b "$COOKIE_JAR" \
  -X POST "$API/api/validate" -H 'Content-Type: application/json' -H 'X-Tuyere: 1' \
  -d '{"config":{}}')
[ "$CSRF_OK_CODE" = "200" ] || fail "POST with cookie + CSRF header should return 200 (got $CSRF_OK_CODE)"
echo "PASS: cookie auth and CSRF protection"
rm -f "$COOKIE_JAR"

echo "=== Cluster nodes ==="
NODES=$(curl -sf -H "$AUTH_HEADER" "$API/api/cluster/nodes")
echo "$NODES" | grep -q '"name"' || fail "cluster nodes"
echo "PASS: cluster nodes"

echo "=== Validate endpoint ==="
VALIDATE=$(curl -sf -X POST "$API/api/validate" \
  -H "$AUTH_HEADER" -H 'Content-Type: application/json' \
  -d '{"config":{"spark.executor.memory":"1g","spark.executor.cores":"4"}}')
echo "$VALIDATE" | grep -q '"findings"' || fail "validate"
echo "PASS: validate"

echo "=== Validate with applyFixes ==="
FIXED=$(curl -sf -X POST "$API/api/validate" \
  -H "$AUTH_HEADER" -H 'Content-Type: application/json' \
  -d '{"config":{"spark.executor.memory":"1g","spark.executor.cores":"8"},"applyFixes":true}')
echo "$FIXED" | grep -q '"fixedConfig"' || fail "validate applyFixes"
echo "PASS: validate applyFixes"

echo "=== Template CRUD ==="
TPL=$(curl -sf -X POST "$API/api/templates" \
  -H "$AUTH_HEADER" -H 'Content-Type: application/json' \
  -d '{"name":"test-tpl","description":"Integration test","spec":"{}","parameters":"[]"}')
TPL_ID=$(echo "$TPL" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
[ -n "$TPL_ID" ] || fail "template create"
curl -sf -H "$AUTH_HEADER" -X DELETE "$API/api/templates/$TPL_ID" > /dev/null
echo "PASS: template CRUD"

# --- Real Spark job submission ---

echo "=== Debug: pod environment ==="
POD_NAME=$(kubectl get pods -l app.kubernetes.io/name=tuyere --namespace "$NAMESPACE" -o jsonpath='{.items[0].metadata.name}')
echo "  Pod: $POD_NAME"
echo "  SA token exists:"
kubectl exec "$POD_NAME" --namespace "$NAMESPACE" -- ls -la /var/run/secrets/kubernetes.io/serviceaccount/ 2>&1 || echo "  (no SA mount)"
echo "  K8s env vars:"
kubectl exec "$POD_NAME" --namespace "$NAMESPACE" -- env 2>&1 | grep KUBERNETES || echo "  (no K8s env vars)"
echo "  Spark submit path:"
kubectl exec "$POD_NAME" --namespace "$NAMESPACE" -- ls -la /opt/spark/bin/spark-submit 2>&1 || echo "  (no spark-submit)"

echo "=== Create SparkPi job ==="
JOB=$(curl -sf -X POST "$API/api/jobs" \
  -H "$AUTH_HEADER" -H 'Content-Type: application/json' \
  -d "{
    \"name\": \"spark-pi\",
    \"namespace\": \"$NAMESPACE\",
    \"image\": \"$SPARK_IMAGE\",
    \"mainClass\": \"org.apache.spark.examples.SparkPi\",
    \"mainApplicationFile\": \"local:///opt/spark/examples/jars/spark-examples_2.13-4.0.0.jar\",
    \"serviceAccount\": \"spark\",
    \"config\": {
      \"spark.executor.instances\": \"1\",
      \"spark.executor.cores\": \"1\",
      \"spark.executor.memory\": \"512m\",
      \"spark.driver.memory\": \"512m\",
      \"spark.kubernetes.authenticate.driver.serviceAccountName\": \"spark\"
    }
  }")
JOB_ID=$(echo "$JOB" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
[ -n "$JOB_ID" ] || fail "job create"
echo "PASS: job created ($JOB_ID)"

echo "=== Submit job ==="
SUBMIT=$(curl -s -w "\nHTTP_CODE:%{http_code}" -H "$AUTH_HEADER" -X POST "$API/api/jobs/$JOB_ID/submit")
SUBMIT_CODE=$(echo "$SUBMIT" | grep 'HTTP_CODE:' | cut -d: -f2)
SUBMIT_BODY=$(echo "$SUBMIT" | grep -v 'HTTP_CODE:')
echo "  Submit response ($SUBMIT_CODE): $SUBMIT_BODY"
[ "$SUBMIT_CODE" -ge 200 ] && [ "$SUBMIT_CODE" -lt 300 ] || fail "job submit HTTP $SUBMIT_CODE: $SUBMIT_BODY"
RUN_ID=$(echo "$SUBMIT_BODY" | grep -o '"runId":"[^"]*"' | head -1 | cut -d'"' -f4)
[ -n "$RUN_ID" ] || fail "job submit: no runId in $SUBMIT_BODY"
echo "PASS: job submitted (run $RUN_ID)"

echo "=== Polling run status (up to 5 min) ==="
MAX_POLLS=60
POLL=0
while [ $POLL -lt $MAX_POLLS ]; do
  STATUS=$(curl -sf -H "$AUTH_HEADER" "$API/api/runs/$RUN_ID/status" || echo '{"state":"UNKNOWN"}')
  STATE=$(echo "$STATUS" | grep -o '"state":"[^"]*"' | head -1 | cut -d'"' -f4)
  echo "  Poll $POLL: state=$STATE"

  if [ "$STATE" = "SUCCEEDED" ]; then
    echo "PASS: run succeeded"
    break
  elif [ "$STATE" = "FAILED" ]; then
    fail "run failed"
  fi

  POLL=$((POLL + 1))
  sleep 5
done

if [ $POLL -ge $MAX_POLLS ]; then
  fail "run did not complete in time (last state: $STATE)"
fi

echo "=== Verify run in history ==="
RUNS=$(curl -sf -H "$AUTH_HEADER" "$API/api/jobs/$JOB_ID/runs")
echo "$RUNS" | grep -q "SUCCEEDED" || fail "run not in history"
echo "PASS: run in history"

echo "=== Verify finished_at is valid ISO 8601 ==="
FINISHED=$(echo "$RUNS" | grep -o '"finished_at":"[^"]*"' | head -1 | cut -d'"' -f4)
[ -n "$FINISHED" ] || fail "finished_at is empty on succeeded run"
echo "$FINISHED" | grep -qE '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}' || fail "finished_at is not ISO 8601: $FINISHED"
echo "PASS: finished_at is valid ($FINISHED)"

echo "=== Verify logs available ==="
LOGS_STATUS=$(curl -sf -o /dev/null -w "%{http_code}" -H "$AUTH_HEADER" "$API/api/runs/$RUN_ID/logs")
[ "$LOGS_STATUS" = "200" ] || echo "WARN: logs endpoint returned $LOGS_STATUS (SSE may have closed)"
echo "PASS: logs endpoint reachable"

echo "=== SSE events endpoint with cookie auth ==="
COOKIE_JAR_SSE=$(mktemp)
curl -sf -c "$COOKIE_JAR_SSE" -X POST "$API/api/login" \
  -H 'Content-Type: application/json' -d "{\"token\": \"$AUTH_TOKEN\"}" > /dev/null
SSE_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -b "$COOKIE_JAR_SSE" \
  -m 3 "$API/api/runs/$RUN_ID/events" 2>/dev/null || true)
echo "  SSE events status: $SSE_STATUS"
# Already-terminal run returns 200 and closes; timeout is also OK (28 = curl timeout)
[ "$SSE_STATUS" = "200" ] || [ "$SSE_STATUS" = "000" ] || fail "SSE events with cookie should work (got $SSE_STATUS)"
echo "PASS: SSE events endpoint with cookie"
rm -f "$COOKIE_JAR_SSE"

echo "=== Spark UI endpoint (run already finished) ==="
SPARKUI_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -H "$AUTH_HEADER" "$API/api/runs/$RUN_ID/spark-ui")
echo "  Spark UI status: $SPARKUI_STATUS"
# 410 Gone expected for finished run
[ "$SPARKUI_STATUS" = "410" ] || [ "$SPARKUI_STATUS" = "400" ] || echo "WARN: Spark UI returned $SPARKUI_STATUS"
echo "PASS: Spark UI endpoint reachable"

# --- Kill test with a long-running job ---

echo "=== Create long-running SparkPi job for kill test ==="
# Executor requests 512g — unschedulable on a kind node, so the driver
# stays RUNNING indefinitely waiting for an executor to appear.
LONG_JOB=$(curl -sf -X POST "$API/api/jobs" \
  -H "$AUTH_HEADER" -H 'Content-Type: application/json' \
  -d "{
    \"name\": \"long-pi\",
    \"namespace\": \"$NAMESPACE\",
    \"image\": \"$SPARK_IMAGE\",
    \"mainClass\": \"org.apache.spark.examples.SparkPi\",
    \"mainApplicationFile\": \"local:///opt/spark/examples/jars/spark-examples_2.13-4.0.0.jar\",
    \"serviceAccount\": \"spark\",
    \"config\": {
      \"spark.executor.instances\": \"1\",
      \"spark.executor.cores\": \"1\",
      \"spark.executor.memory\": \"512g\",
      \"spark.driver.memory\": \"512m\",
      \"spark.kubernetes.authenticate.driver.serviceAccountName\": \"spark\"
    }
  }")
LONG_JOB_ID=$(echo "$LONG_JOB" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
[ -n "$LONG_JOB_ID" ] || fail "long job create"

LONG_SUBMIT_RESP=$(curl -s -w "\nHTTP_CODE:%{http_code}" -H "$AUTH_HEADER" -X POST "$API/api/jobs/$LONG_JOB_ID/submit")
LONG_SUBMIT_CODE=$(echo "$LONG_SUBMIT_RESP" | grep 'HTTP_CODE:' | cut -d: -f2)
LONG_SUBMIT_BODY=$(echo "$LONG_SUBMIT_RESP" | grep -v 'HTTP_CODE:')
[ "$LONG_SUBMIT_CODE" -ge 200 ] && [ "$LONG_SUBMIT_CODE" -lt 300 ] || fail "long job submit HTTP $LONG_SUBMIT_CODE: $LONG_SUBMIT_BODY"
LONG_RUN_ID=$(echo "$LONG_SUBMIT_BODY" | grep -o '"runId":"[^"]*"' | head -1 | cut -d'"' -f4)
[ -n "$LONG_RUN_ID" ] || fail "long job submit: no runId"

echo "  Waiting for RUNNING state (up to 2 min)..."
WAIT_POLLS=24
WAIT_POLL=0
while [ $WAIT_POLL -lt $WAIT_POLLS ]; do
  WAIT_STATUS=$(curl -sf -H "$AUTH_HEADER" "$API/api/runs/$LONG_RUN_ID/status" || echo '{"state":"UNKNOWN"}')
  WAIT_STATE=$(echo "$WAIT_STATUS" | grep -o '"state":"[^"]*"' | head -1 | cut -d'"' -f4)
  echo "  Wait poll $WAIT_POLL: state=$WAIT_STATE"
  if [ "$WAIT_STATE" = "RUNNING" ]; then
    break
  fi
  WAIT_POLL=$((WAIT_POLL + 1))
  sleep 5
done
[ "$WAIT_STATE" = "RUNNING" ] || fail "long job never reached RUNNING (last: $WAIT_STATE)"
echo "PASS: long job is RUNNING"

echo "=== Kill run ==="
KILL_RESP=$(curl -s -w "\nHTTP_CODE:%{http_code}" -H "$AUTH_HEADER" -X POST "$API/api/runs/$LONG_RUN_ID/kill")
KILL_CODE=$(echo "$KILL_RESP" | grep 'HTTP_CODE:' | cut -d: -f2)
KILL_BODY=$(echo "$KILL_RESP" | grep -v 'HTTP_CODE:')
echo "  Kill response ($KILL_CODE): $KILL_BODY"
[ "$KILL_CODE" -eq 200 ] || fail "kill returned HTTP $KILL_CODE: $KILL_BODY"
echo "PASS: kill accepted (HTTP 200)"

echo "  Verifying run state is KILLED..."
sleep 5
KILL_STATUS=$(curl -sf -H "$AUTH_HEADER" "$API/api/runs/$LONG_RUN_ID/status" || echo '{"state":"UNKNOWN"}')
KILL_STATE=$(echo "$KILL_STATUS" | grep -o '"state":"[^"]*"' | head -1 | cut -d'"' -f4)
echo "  Post-kill state: $KILL_STATE"
[ "$KILL_STATE" = "KILLED" ] || fail "expected KILLED but got $KILL_STATE"
echo "PASS: run state is KILLED"

echo "  Verifying driver pod is gone..."
DRIVER_PODS=$(kubectl get pods -l "tuyerelab.dev/run-id=$LONG_RUN_ID,spark-role=driver" \
  --namespace "$NAMESPACE" --no-headers 2>/dev/null | grep -v Terminating || true)
if [ -z "$DRIVER_PODS" ]; then
  echo "PASS: driver pod deleted"
else
  echo "  Remaining pods: $DRIVER_PODS"
  fail "driver pod still exists after kill"
fi

echo ""
echo "=== ALL INTEGRATION TESTS PASSED ==="
