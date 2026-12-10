# Why Pods Use More Memory Than spark.executor.memory

A common surprise: you set `spark.executor.memory=8g` but `kubectl top pod` shows the executor using 10+ GiB. The pod isn't leaking — Spark requests more memory than you configured because the Kubernetes memory request includes several components beyond executor memory.

## The full picture

The container memory request that Kubernetes sees is:

```
pod_memory = executor_memory + overhead + off_heap + pyspark_memory
```

For a typical JVM job with `spark.executor.memory=8g`:

```
executor_memory  =  8,192 MiB   (your setting)
overhead         =    820 MiB   (max(384, 0.10 × 8192))
off_heap         =      0 MiB   (not enabled)
pyspark_memory   =      0 MiB   (JVM job)
─────────────────────────────
pod_memory       =  9,012 MiB   ← what K8s sees
```

That's **10% more** than what you configured. For PySpark, the gap is much larger.

## Component breakdown

### 1. Executor memory (`spark.executor.memory`)

This is the JVM heap. Spark divides it into execution memory (shuffles, joins, sorts) and storage memory (cached data). It's the number you set, and it's the floor of what the pod needs.

### 2. Memory overhead

```
overhead = max(384 MiB, factor × executor_memory)
```

| Job type | Default factor | Source |
|----------|---------------|--------|
| JVM (Scala/Java) | 0.10 | [Spark docs](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties) |
| PySpark / R | 0.40 | [Spark docs](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties) |

The overhead covers:
- JVM metaspace, compressed class space, thread stacks
- NIO direct buffers (used by Netty for shuffle data transfer)
- Native libraries (LZ4, Snappy, BLAS)
- For PySpark: the Python worker process and its memory

If the overhead is too low, the pod's resident memory exceeds the K8s limit and the pod gets OOMKilled. See [overhead-too-low](/rules/overhead-too-low).

### 3. Off-heap memory (`spark.memory.offHeap.size`)

When `spark.memory.offHeap.enabled=true`, Spark allocates a separate off-heap region for execution memory. This is added on top of the heap and overhead. It's zero unless you explicitly enable it.

If you enable off-heap but forget to set the size, the executor crashes — see [offheap-no-size](/rules/offheap-no-size).

### 4. PySpark memory (`spark.executor.pyspark.memory`)

An optional hard limit on the Python worker's memory (Spark 3.0+). When set, it's added to the pod memory request. Without it, the Python process shares the overhead budget.

## Why PySpark pods are bigger

For the same `spark.executor.memory=8g`:

**JVM job:**
```
8,192 + max(384, 0.10 × 8,192) = 8,192 + 820 = 9,012 MiB
```

**PySpark job:**
```
8,192 + max(384, 0.40 × 8,192) = 8,192 + 3,277 = 11,469 MiB
```

PySpark pods request **27% more** than JVM pods with the same executor memory setting. If you override the overhead factor below 0.40 for a PySpark job, the linter warns you — see [pyspark-low-overhead](/rules/pyspark-low-overhead).

## What happens when you get it wrong

| Mistake | Symptom | Linter rule |
|---------|---------|-------------|
| Overhead too low | OOMKilled pods under load | [overhead-too-low](/rules/overhead-too-low) |
| Overhead too high | Wasted memory, fewer executors per node | [overhead-too-high](/rules/overhead-too-high) |
| PySpark with JVM overhead | OOMKilled Python workers | [pyspark-low-overhead](/rules/pyspark-low-overhead) |
| Off-heap enabled, size=0 | Executor crash on first off-heap op | [offheap-no-size](/rules/offheap-no-size) |

## Calculating pod memory yourself

Use the Tuyere calculator to see the exact breakdown:

```bash
tuyere --preset m5.2xlarge --cores 4 --executor-memory 8192
```

Or open the [web calculator](https://toolkit.tuyerelab.dev) and enter your executor settings. The overhead, pod memory, and executors-per-node are computed instantly.

The full formulas are in [Formulas](/guide/formulas).

## Practical advice

1. **Don't fight the overhead.** The 10% default for JVM and 40% for PySpark exist for a reason. Override only when you've measured actual memory usage.

2. **Size from the node down.** Start with allocatable memory, subtract overhead, and that gives you the maximum executor memory. See [Sizing Executors](/guide/sizing-executors) for a worked example.

3. **Watch for OOMKilled.** If pods are killed by K8s (exit code 137, reason OOMKilled), the overhead is likely too low. The linter catches the most common cases, but workload-specific memory pressure needs monitoring.
