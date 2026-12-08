# Spark-on-K8s Toolkit

A pure-calculation toolkit for sizing and sanity-checking Apache Spark on Kubernetes.
No LLM calls, no backend, no telemetry, no paid services.

**[Live Calculator](https://anvarsh1.github.io/spark-k8s-toolkit/)**

## What It Does

The **Pod Packing Calculator** helps you right-size Spark executor pods for Kubernetes nodes:

- Calculates memory overhead, pod memory request, and executors per node
- Shows wasted CPU and memory per node
- Warns about common misconfigurations (low PySpark overhead, missing shuffle tracking, etc.)
- Suggests better executor sizing for tighter node packing
- Generates ready-to-paste Spark config and SparkApplication YAML
- Supports Spark 2.4, 3.x, and 4.x with version-specific properties and docs links
- Works with static and dynamic allocation modes

## Architecture

```
core/     Python library — pure calculation functions, no I/O
cli/      Python CLI — same calculations as flags + table/JSON output
web/      TypeScript/Vite static site — same formulas running client-side
```

The core logic is implemented in Python for the CLI and tests, and ported to TypeScript
for the browser. Both implementations share identical version data, formulas, and presets.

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
spark-k8s --preset m5.2xlarge --cores 4 --executor-memory 8192 --executors 20

# PySpark job with custom overhead
spark-k8s --preset r5.2xlarge --cores 2 --executor-memory 4096 \
  --job-type pyspark --overhead-factor 0.5 --executors 50

# Dynamic allocation
spark-k8s --preset m5.4xlarge --cores 4 --executor-memory 8192 \
  --allocation dynamic --min-executors 2 --initial-executors 10 --max-executors 100

# JSON output
spark-k8s --preset m5.xlarge --cores 2 --executor-memory 4096 --executors 5 --json

# Custom node spec
spark-k8s --vcpu 16 --memory 65536 --allocatable-cpu 15.5 --allocatable-memory 63000 \
  --cores 4 --executor-memory 8192 --executors 20

# List presets
spark-k8s --list-presets
```

## EC2 Presets

Presets include estimated allocatable resources after kubelet and system reserved.
These are **estimates** — use `kubectl describe node` for real values on your cluster.

| Instance | vCPU | Memory | Est. Alloc CPU | Est. Alloc Mem |
|----------|------|--------|---------------|----------------|
| m5.xlarge | 4 | 16 GiB | 3.92 | 15,164 MiB |
| m5.2xlarge | 8 | 32 GiB | 7.92 | 31,484 MiB |
| m5.4xlarge | 16 | 64 GiB | 15.92 | 64,220 MiB |
| r5.xlarge | 4 | 32 GiB | 3.92 | 31,484 MiB |
| r5.2xlarge | 8 | 64 GiB | 7.92 | 64,220 MiB |
| c5.xlarge | 4 | 8 GiB | 3.92 | 7,404 MiB |
| c5.2xlarge | 8 | 16 GiB | 7.92 | 15,164 MiB |

## Version Differences

| Feature | Spark 2.4 | Spark 3.x | Spark 4.x |
|---------|-----------|-----------|-----------|
| Dynamic allocation on K8s | No | Yes (shuffle tracking) | Yes |
| Per-role overhead factor | No | Yes (since 3.3) | Yes |
| Decommissioning | No | Yes (since 3.1) | Yes |
| Driver request.cores | No | Yes (since 3.0) | Yes |
| minMemoryOverhead property | No | No (hardcoded 384) | Yes |

## Docs References

Every warning, result, and config line in the toolkit links to the specific Spark documentation:

- [Spark 4.0 on K8s](https://spark.apache.org/docs/4.0.0/running-on-kubernetes.html)
- [Spark 3.5 on K8s](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html)
- [Spark 2.4 on K8s](https://archive.apache.org/dist/spark/docs/2.4.0/running-on-kubernetes.html)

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
spark-k8s --list-presets

# Web
cd ../web
npm install
npm run dev    # dev server at localhost:5173
npm run build  # production build with type-checking
```

## Contributing

See **[CONTRIBUTING.md](CONTRIBUTING.md)** for how to set up locally, add linter rules, and submit changes.

Found a wrong or missing linter rule? [Open an issue](https://github.com/AnvarSh1/spark-k8s-toolkit/issues/new?template=wrong-or-missing-rule.yml).

## Future Tools

Planned but not yet built:
1. **Spot-Readiness Checklist** — generate decommissioning and shuffle handling config
2. **Event-Log Analyzer** — parse Spark event logs offline and feed into the calculator

## License

MIT

---

Not affiliated with the Apache Software Foundation. Apache Spark is a trademark of the ASF.
