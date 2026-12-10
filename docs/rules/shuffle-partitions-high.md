---
title: "Shuffle Partitions Too High"
---

# Shuffle Partitions Too High <Badge type="warning" text="warning" />

**Rule ID:** `shuffle-partitions-high`

Very high shuffle partition counts relative to total cores add scheduling overhead.

## What it detects

Each shuffle partition becomes a separate task. When the ratio of partitions to cores is very high, the driver spends significant time scheduling tasks and each task processes very little data. This also produces many small output files. AQE can coalesce small partitions in Spark 3.2+, which mitigates the problem.

**Example config that triggers this rule:**

```properties
spark.executor.cores  4
spark.executor.instances  10
spark.sql.shuffle.partitions  50000
```

## How to fix

Reduce spark.sql.shuffle.partitions, or rely on AQE coalescing (Spark 3.2+).


## Applies to

Spark versions: 2.4, 3.x, 4.x

## Related keys

[`spark.sql.shuffle.partitions`](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties) · [`spark.executor.cores`](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties) · [`spark.executor.instances`](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties) · [`spark.sql.adaptive.enabled`](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties)

[Official Spark documentation](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties)
