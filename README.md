<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/tuyere-logo-dark.svg">
    <img alt="Tuyere" src="docs/brand/tuyere-logo-light.svg" height="72">
  </picture>
</p>

<p align="center">
  Sizing and tuning for Apache Spark on Kubernetes.<br>
  No backend, no telemetry, no ads, no paid services.
</p>

<p align="center">
  <a href="https://toolkit.tuyerelab.dev/">Live Calculator</a> · <a href="https://github.com/AnvarSh1/tuyere">GitHub</a>
</p>

---

## What It Does

**Tuyere** helps you right-size Apache Spark executor pods for Kubernetes:

- Calculates memory overhead, pod memory request, and executors per node
- Shows wasted CPU and memory per node
- Warns about common misconfigurations (low PySpark overhead, missing shuffle tracking, etc.)
- Suggests better executor sizing for tighter node packing
- Generates ready-to-paste Spark config and SparkApplication YAML
- Lints Spark config with version-aware rules and docs links
- Estimates cluster cost (on-demand vs spot)
- Supports Spark 2.4, 3.x, and 4.x with version-specific properties and docs links

### Why the name?

A tuyere is the nozzle that feeds air to a blast furnace — the small piece that makes the whole thing work efficiently. That is what this tool does for Spark on Kubernetes: it helps you feed the right resources to your cluster so nothing is wasted.

## Architecture

```
core/                     Python library — pure calculation functions, no I/O
cli/                      Python CLI — same calculations as flags + table/JSON output
web/                      TypeScript/Vite static site — same formulas running client-side
packages/control-plane/   Node/Fastify server — submit, track, and schedule Spark jobs
packages/console/         TypeScript/Vite console UI for the control plane
helm/tuyere/              Helm chart for deploying the control plane on K8s
```

The core logic is implemented in Python for the CLI and tests, and ported to TypeScript for the browser. Both implementations share identical version data, formulas, and presets.

The control plane is a separate server that manages Spark job lifecycle on Kubernetes — submit, validate config, track runs, stream logs, and schedule recurring jobs.

## Formulas

All formulas are verified against the official Spark documentation:

### Memory Overhead

```
overhead = max(384 MiB, factor × executor_memory)
```

- Default factor: **0.1** for JVM jobs (Scala/Java), **0.4** for non-JVM jobs (PySpark, R)
- 384 MiB is Spark's minimum (`spark.executor.minMemoryOverhead` in 4.x, hardcoded in earlier versions)
- Source: [Spark 4.0 Configuration](https://spark.apache.org/docs/4.0.0/configuration.html#application-properties)

### Pod Memory Request

```
pod_memory = executor_memory + overhead + off_heap + pyspark_memory
```

This is what Kubernetes sees as the container memory request.
Source: [Spark 4.0 K8s Container Spec](https://spark.apache.org/docs/4.0.0/running-on-kubernetes.html#container-spec)

### Executors Per Node

```
executors_per_node = min(
    floor(allocatable_cpu / executor_cores),
    floor(allocatable_memory / pod_memory)
)
```

Where `allocatable` = node capacity minus kubelet, system, and DaemonSet reserves.

### Nodes Needed

```
nodes = ceil(executor_count / executors_per_node)
```

## CLI Usage

```bash
# Install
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

# Custom node spec
tuyere --vcpu 16 --memory 65536 --allocatable-cpu 15.5 --allocatable-memory 63000 \
  --cores 4 --executor-memory 8192 --executors 20

# List presets
tuyere --list-presets

# Lint a config file
tuyere --lint spark-defaults.conf --spark-version 3.x --job-type pyspark
```

## Cloud Presets

Presets include estimated allocatable resources after kubelet and system reserved for AWS (EKS), Azure (AKS), and GCP (GKE). These are **estimates** — use `kubectl describe node` for real values on your cluster.

| Instance | vCPU | Memory | Est. Alloc CPU | Est. Alloc Mem |
|----------|------|--------|---------------|----------------|
| m5.xlarge | 4 | 16 GiB | 3.92 | 15,164 MiB |
| m5.2xlarge | 8 | 32 GiB | 7.92 | 31,484 MiB |
| m5.4xlarge | 16 | 64 GiB | 15.92 | 64,220 MiB |
| r5.xlarge | 4 | 32 GiB | 3.92 | 31,484 MiB |
| r5.2xlarge | 8 | 64 GiB | 7.92 | 64,220 MiB |
| c5.xlarge | 4 | 8 GiB | 3.92 | 7,404 MiB |
| c5.2xlarge | 8 | 16 GiB | 7.92 | 15,164 MiB |

Run `tuyere --list-presets` for the full list including Azure and GCP instances.

## Version Differences

| Feature | Spark 2.4 | Spark 3.x | Spark 4.x |
|---------|-----------|-----------|-----------|
| Dynamic allocation on K8s | No | Yes (shuffle tracking) | Yes |
| Per-role overhead factor | No | Yes (since 3.3) | Yes |
| Decommissioning | No | Yes (since 3.1) | Yes |
| Driver request.cores | No | Yes (since 3.0) | Yes |
| minMemoryOverhead property | No | No (hardcoded 384) | Yes |

## Docs References

Every warning, result, and config line links to the specific Spark documentation:

- [Spark 4.0 on K8s](https://spark.apache.org/docs/4.0.0/running-on-kubernetes.html)
- [Spark 3.5 on K8s](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html)
- [Spark 2.4 on K8s](https://archive.apache.org/dist/spark/docs/2.4.0/running-on-kubernetes.html)

Some linter rules are based on community best practices rather than official documentation. These are labelled as heuristics in the UI. Properties whose exact introduction version could not be confirmed are marked as unverified. See **[docs/VERIFY.md](docs/VERIFY.md)** for the full list.

## Development

```bash
# Python core + tests
cd core
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
pytest -v

# CLI (with the core venv active)
cd ../cli
pip install -e .
tuyere --list-presets

# Web
cd ../web
npm install
npm run dev    # dev server at localhost:5173
npm run build  # production build with type-checking

# Control plane
cd ../packages/control-plane
npm install
npm test       # run tests
npm run dev    # dev server at localhost:8420
```

## Contributing

See **[CONTRIBUTING.md](CONTRIBUTING.md)** for how to set up locally, add linter rules, and submit changes.

Found a wrong or missing linter rule? [Open an issue](https://github.com/AnvarSh1/tuyere/issues/new?template=wrong-or-missing-rule.yml).

## Control Plane (in development)

A Fastify + SQLite server for managing Spark jobs on Kubernetes:

- **Job management** — create, list, submit, and kill Spark jobs via REST API
- **Run tracking** — track job state (SUBMITTING → PENDING → RUNNING → SUCCEEDED/FAILED)
- **Config validation** — lint Spark config before submission with version-aware rules
- **Log streaming** — stream driver pod logs via Server-Sent Events
- **Templates** — reusable job specs with parameterized placeholders
- **Schedules** — cron-based job scheduling with concurrency policies
- **Cluster info** — query node allocatable resources from the K8s API
- **Spark UI proxy** — reverse-proxy into driver pod Spark UI via K8s port-forward
- **Console UI** — vanilla TS/Vite console with job management, templates, schedules, log viewer

```bash
cd packages/control-plane
npm install
npm run dev    # dev server at localhost:8420

# Environment config
TUYERE_PORT=8420           # server port
TUYERE_DB_PATH=./tuyere.db # SQLite database path
TUYERE_NAMESPACE=default   # default K8s namespace
TUYERE_KUBE_CONTEXT=       # optional kubeconfig context
```

No telemetry, no cloud accounts, no external services. Talks directly to your cluster via kubeconfig.

### Try It Locally

**Without a cluster** — run control plane and console directly (job CRUD, templates, schedules, config validation all work; submit/tracking/logs require a cluster):

```bash
# Terminal 1
cd packages/control-plane && npm install && npm run dev

# Terminal 2
cd packages/console && npm install && npm run dev
# Open http://localhost:8421
```

**With kind** — full end-to-end including cluster features:

```bash
# Install kind: brew install kind (macOS) or https://kind.sigs.k8s.io
kind create cluster --name tuyere-dev

# Build and load image
docker build -f packages/control-plane/Dockerfile -t tuyere/control-plane:dev .
kind load docker-image tuyere/control-plane:dev --name tuyere-dev

# Deploy with Helm
helm install tuyere helm/tuyere \
  --set image.tag=dev \
  --set image.pullPolicy=Never \
  --set config.sparkSubmitPath=/usr/bin/false \
  --wait

# Access the console
kubectl port-forward svc/tuyere-tuyere 8420:8420
# Open http://localhost:8420
```

**Submit real Spark jobs on kind** — run actual Spark workloads locally:

```bash
# 1. Create a kind cluster (skip if already running)
kind create cluster --name tuyere-dev

# 2. Download Spark (if you don't have it)
curl -LO https://archive.apache.org/dist/spark/spark-3.5.3/spark-3.5.3-bin-hadoop3.tgz
tar xzf spark-3.5.3-bin-hadoop3.tgz

# 3. Load Spark image into kind so driver/executor pods can run
docker pull apache/spark:3.5.3
kind load docker-image apache/spark:3.5.3 --name tuyere-dev

# 4. Create RBAC for Spark pods (needed for driver to manage executor pods)
kubectl create serviceaccount spark
kubectl create clusterrolebinding spark-role \
  --clusterrole=edit --serviceaccount=default:spark

# 5. Run the control plane locally (uses your kubeconfig)
cd packages/control-plane
TUYERE_SPARK_SUBMIT_PATH=$PWD/../../spark-3.5.3-bin-hadoop3/bin/spark-submit \
TUYERE_KUBE_CONTEXT=kind-tuyere-dev \
npm run dev

# 6. In another terminal, run the console
cd packages/console && npm run dev
# Open http://localhost:8421
```

Create a job in the console with:
- **Image**: `apache/spark:3.5.3`
- **Main class**: `org.apache.spark.examples.SparkPi`
- **Application file**: `local:///opt/spark/examples/jars/spark-examples_2.12-3.5.3.jar`
- Add config `spark.kubernetes.authenticate.driver.serviceAccountName` = `spark`

Hit Submit and watch the run state transition through the UI. Logs stream live from the driver pod.

**Automated integration test** (creates cluster, tests API endpoints, tears down):

```bash
./scripts/kind-integration-test.sh
```

### Deployment

```bash
# Build Docker image (from repo root)
docker build -f packages/control-plane/Dockerfile -t tuyere/control-plane:latest .

# Deploy with Helm
helm install tuyere helm/tuyere \
  --set image.tag=latest \
  --set config.namespace=spark-jobs
```

## Roadmap

Planned but not yet built:
2. **Spot-Readiness Checklist** — generate decommissioning and shuffle handling config
3. **Event-Log Analyzer** — parse Spark event logs offline and feed into the calculator

Out of scope for now: multi-user auth, file upload, multi-cluster, notebooks, Spark Connect, cost tracking beyond the existing estimator, autoscaling advice beyond the existing tools.

## License

MIT

---

Apache Spark, Spark and the Spark logo are trademarks of the Apache Software Foundation. This project is not affiliated with or endorsed by the ASF.
