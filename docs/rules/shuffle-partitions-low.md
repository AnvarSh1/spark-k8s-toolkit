---
title: "Shuffle Partitions Too Low"
---

# Shuffle Partitions Too Low <Badge type="warning" text="warning" />

**Rule ID:** `shuffle-partitions-low`

Shuffle partition count below total cores leaves cores idle during shuffles.

## What it detects

During a shuffle stage, Spark creates one task per partition. If there are fewer partitions than total executor cores, some cores sit idle. AQE can coalesce small partitions but cannot add new ones, so the initial count is a floor on parallelism.

**Example config that triggers this rule:**

```properties
spark.executor.cores  4
spark.executor.instances  10
spark.sql.shuffle.partitions  10
```

## How to fix

Set spark.sql.shuffle.partitions to at least 2x total executor cores.

**Before:**

```properties
spark.executor.cores  4
spark.executor.instances  10
spark.sql.shuffle.partitions  10
```

**After:**

```properties
spark.executor.cores  4
spark.executor.instances  10
spark.sql.shuffle.partitions  80
```


## Applies to

Spark versions: 2.4, 3.x, 4.x

## Related keys

[`spark.sql.shuffle.partitions`](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties) · [`spark.executor.cores`](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties) · [`spark.executor.instances`](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties)

[Official Spark documentation](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties)
