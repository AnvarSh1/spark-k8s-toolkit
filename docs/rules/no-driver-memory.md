---
title: "No Driver Memory Set"
---

# No Driver Memory Set <Badge type="info" text="info" />

**Rule ID:** `no-driver-memory`

Driver memory defaults to 1g when not set explicitly.

## What it detects

The driver collects results, broadcasts variables and coordinates the job. With large collect() calls, broadcast joins or many partitions, 1g may not be enough and the driver OOMKills. Setting it explicitly makes resource usage predictable and avoids surprises in production.

**Example config that triggers this rule:**

```properties
spark.executor.cores  4
spark.executor.memory  8g
```

## How to fix

Set spark.driver.memory explicitly (2g is a common starting point).

**Before:**

```properties
spark.executor.cores  4
spark.executor.memory  8g
```

**After:**

```properties
spark.executor.cores  4
spark.executor.memory  8g
spark.driver.memory  2g
```


## Applies to

Spark versions: 2.4, 3.x, 4.x

## Related keys

[`spark.driver.memory`](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties)

[Official Spark documentation](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties)
