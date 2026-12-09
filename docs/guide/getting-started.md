# Getting Started

## Calculator (no install needed)

Open [toolkit.tuyerelab.dev](https://toolkit.tuyerelab.dev), pick a cloud preset or enter your node specs, and configure your executors. The calculator shows pod memory, executors per node, wasted resources, and suggested config.

## CLI

```bash
cd core && pip install -e .
cd ../cli && pip install -e .

# Basic usage with an EC2 preset
tuyere --preset m5.2xlarge --cores 4 --executor-memory 8192 --executors 20

# PySpark job with custom overhead
tuyere --preset r5.2xlarge --cores 2 --executor-memory 4096 \
  --job-type pyspark --overhead-factor 0.5 --executors 50

# Dynamic allocation
tuyere --preset m5.4xlarge --cores 4 --executor-memory 8192 \
  --allocation dynamic --min-executors 2 --initial-executors 10 --max-executors 100

# JSON output
tuyere --preset m5.xlarge --cores 2 --executor-memory 4096 --executors 5 --json

# Lint a config file
tuyere --lint spark-defaults.conf --spark-version 3.x --job-type pyspark
```

## Control Plane

### Without a cluster

Run the control plane and console locally. Job CRUD, templates, schedules, and config validation all work. Submit/tracking/logs require a cluster.

```bash
# Terminal 1: control plane
cd packages/control-plane && npm install && npm run dev

# Terminal 2: console UI
cd packages/console && npm install && npm run dev
# Open http://localhost:8421
```

### With kind (full end-to-end)

```bash
# Create cluster
kind create cluster --name tuyere-dev

# Build and load images
docker build -f packages/control-plane/Dockerfile -t tuyere/control-plane:dev .
kind load docker-image tuyere/control-plane:dev --name tuyere-dev
docker pull apache/spark:4.0.0
kind load docker-image apache/spark:4.0.0 --name tuyere-dev

# Deploy
helm install tuyere helm/tuyere \
  --set image.tag=dev \
  --set image.pullPolicy=Never \
  --set rbac.clusterNodes=true \
  --set sparkDriver.serviceAccount.create=true \
  --wait

# Access
kubectl port-forward svc/tuyere 8420:8420
# Open http://localhost:8420
```

Create a job in the console with:
- **Image**: `apache/spark:4.0.0`
- **Main class**: `org.apache.spark.examples.SparkPi`
- **Application file**: `local:///opt/spark/examples/jars/spark-examples_2.13-4.0.0.jar`
- Add config: `spark.kubernetes.authenticate.driver.serviceAccountName` = `spark`

Hit Submit and watch the run state transition. Logs stream live from the driver pod.

### With the published image

```bash
helm install tuyere helm/tuyere \
  --set image.repository=ghcr.io/anvarsh1/tuyere \
  --set image.tag=0.1.0 \
  --set config.namespace=spark-jobs \
  --set sparkDriver.serviceAccount.create=true

kubectl port-forward svc/tuyere 8420:8420
```

See the [Helm installation guide](/helm/) for full details.
