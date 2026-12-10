---
title: "PySpark / R Overhead Below Default"
---

# PySpark / R Overhead Below Default <Badge type="warning" text="warning" />

**Rule ID:** `pyspark-low-overhead`

Non-JVM jobs need higher memory overhead for Python or R worker processes.

## What it detects

PySpark and SparkR start a separate Python or R worker process alongside the JVM in each executor. Spark defaults memoryOverheadFactor to 0.40 for these job types to cover that extra process. Lowering it below 0.40 risks OOMKilled pods when the worker process allocates memory that the overhead budget cannot cover.

**Example config that triggers this rule:**

```properties
spark.executor.memory  4g
spark.executor.memoryOverheadFactor  0.1
```

## How to fix

Set spark.executor.memoryOverheadFactor to at least 0.4 (the Spark default for non-JVM jobs).

**Before:**

```properties
spark.executor.memory  4g
spark.executor.memoryOverheadFactor  0.1
```

**After:**

```properties
spark.executor.memory  4g
spark.executor.memoryOverheadFactor  0.4
```


## Applies to

Spark versions: 2.4, 3.x, 4.x

## Related keys

[`spark.executor.memoryOverheadFactor`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties) · [`spark.kubernetes.memoryOverheadFactor`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)

[Official Spark documentation](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)
