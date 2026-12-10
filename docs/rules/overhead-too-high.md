---
title: "Memory Overhead Too High"
---

# Memory Overhead Too High <Badge type="warning" text="warning" />

**Rule ID:** `overhead-too-high`

Memory overhead above 50% of executor memory is likely wasteful.

## What it detects

The overhead portion is excluded from Spark managed memory, so the execution and storage pools cannot use it. Allocating more than half the total to overhead wastes memory that could serve data caches or shuffle buffers, unless the workload genuinely uses heavy off-heap allocations or PySpark UDFs.

**Example config that triggers this rule:**

```properties
spark.executor.memory  4g
spark.executor.memoryOverhead  4g
```

## How to fix

Reduce spark.executor.memoryOverhead to 10-20% of executor memory, unless the workload has verified off-heap or Python memory needs.


## Applies to

Spark versions: 2.4, 3.x, 4.x

## Related keys

[`spark.executor.memoryOverhead`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties) · [`spark.executor.memory`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)

[Official Spark documentation](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)
