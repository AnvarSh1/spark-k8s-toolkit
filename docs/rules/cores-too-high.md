---
title: "Executor Cores Too High"
---

# Executor Cores Too High <Badge type="warning" text="warning" />

**Rule ID:** `cores-too-high`

Executor cores above 5 increase GC pressure and reduce parallelism.

## What it detects

Each executor runs in a single JVM. With more than 5 cores, the garbage collector contends with many concurrent task threads, increasing pause times. Splitting the same total cores across more executors gives better parallelism and shorter GC pauses. This is a widely cited community rule of thumb (Cloudera, Databricks), not an official Spark recommendation.

**Example config that triggers this rule:**

```properties
spark.executor.cores  8
```

## How to fix

Set spark.executor.cores to 4 or 5 and increase the executor count to maintain total parallelism.

**Before:**

```properties
spark.executor.cores  8
```

**After:**

```properties
spark.executor.cores  5
```


## Applies to

Spark versions: 2.4, 3.x, 4.x

## Related keys

[`spark.executor.cores`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)

[Official Spark documentation](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)
