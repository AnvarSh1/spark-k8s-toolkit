---
title: "Memory Overhead Too Low"
---

# Memory Overhead Too Low <Badge type="warning" text="warning" />

**Rule ID:** `overhead-too-low`

Memory overhead below 10% of executor memory risks OOMKilled pods.

## What it detects

Kubernetes terminates a pod when its resident memory exceeds the container memory limit. The overhead budget covers JVM internals, thread stacks, NIO buffers and native libraries. Setting it below the 10% default leaves less room for these allocations, making OOMKill more likely under load.

**Example config that triggers this rule:**

```properties
spark.executor.memory  8g
spark.executor.memoryOverhead  256m
```

## How to fix

Remove the explicit override and let Spark use its default: max(384 MiB, 10% of executor memory). Or set spark.executor.memoryOverhead to at least 10% of executor memory.

**Before:**

```properties
spark.executor.memory  8g
spark.executor.memoryOverhead  256m
```

**After:**

```properties
spark.executor.memory  8g
spark.executor.memoryOverhead  820m
```


## Applies to

Spark versions: 2.4, 3.x, 4.x

## Related keys

[`spark.executor.memoryOverhead`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties) · [`spark.executor.memory`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)

[Official Spark documentation](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)
