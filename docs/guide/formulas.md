# Formulas

All formulas are verified against the official Spark documentation. Sources are linked inline.

## Memory Overhead

```
overhead = max(384 MiB, factor × executor_memory)
```

- Default factor: **0.1** for JVM jobs (Scala/Java), **0.4** for non-JVM jobs (PySpark, R)
- 384 MiB is Spark's minimum (`spark.executor.minMemoryOverhead` in 4.x, hardcoded in earlier versions)
- Source: [Spark 4.0 Configuration](https://spark.apache.org/docs/4.0.0/configuration.html#application-properties)

## Pod Memory Request

```
pod_memory = executor_memory + overhead + off_heap + pyspark_memory
```

This is what Kubernetes sees as the container memory request.

Source: [Spark 4.0 K8s Container Spec](https://spark.apache.org/docs/4.0.0/running-on-kubernetes.html#container-spec)

## Executors Per Node

```
executors_per_node = min(
    floor(allocatable_cpu / executor_cores),
    floor(allocatable_memory / pod_memory)
)
```

Where `allocatable` = node capacity minus kubelet, system, and DaemonSet reserves.

## Nodes Needed

```
nodes = ceil(executor_count / executors_per_node)
```

## Wasted Resources

```
wasted_cpu = allocatable_cpu - (executors_per_node × executor_cores)
wasted_memory = allocatable_memory - (executors_per_node × pod_memory)
```

## Cost Estimation

```
cost_per_node_hour = user_provided_price
total_node_hours = nodes × runtime_hours
total_cost = total_node_hours × cost_per_node_hour
```

Cost calculations use user-provided $/hr values. Tuyere does not embed, fetch, or assume any cloud pricing.

## Cloud Presets

Presets include estimated allocatable resources after kubelet and system reserved for AWS (EKS), Azure (AKS), and GCP (GKE). These are **estimates** — always verify with `kubectl describe node` on your cluster.

| Instance | vCPU | Memory | Est. Alloc CPU | Est. Alloc Mem |
|----------|------|--------|----------------|----------------|
| m5.xlarge | 4 | 16 GiB | 3.92 | 15,164 MiB |
| m5.2xlarge | 8 | 32 GiB | 7.92 | 31,484 MiB |
| m5.4xlarge | 16 | 64 GiB | 15.92 | 64,220 MiB |
| r5.xlarge | 4 | 32 GiB | 3.92 | 31,484 MiB |
| r5.2xlarge | 8 | 64 GiB | 7.92 | 64,220 MiB |

Run `tuyere --list-presets` for the full list including Azure and GCP instances.

## Version Differences

| Feature | Spark 2.4 | Spark 3.x | Spark 4.x |
|---------|-----------|-----------|-----------|
| Dynamic allocation on K8s | No | Yes (shuffle tracking) | Yes |
| Per-role overhead factor | No | Yes (since 3.3) | Yes |
| Decommissioning | No | Yes (since 3.1) | Yes |
| Driver request.cores | No | Yes (since 3.0) | Yes |
| minMemoryOverhead property | No | No (hardcoded 384) | Yes |
