---
title: "Single Executor"
---

# Single Executor <Badge type="warning" text="warning" />

**Rule ID:** `single-executor`

Only 1 executor configured — parallelism is limited to spark.executor.cores.

## What it detects

With a single executor, the job can run at most spark.executor.cores tasks in parallel. This is often a copy-paste mistake from local testing. For distributed workloads, more executors give proportionally more parallelism and fault tolerance.

**Example config that triggers this rule:**

```properties
spark.executor.instances  1
spark.executor.cores  4
```

## How to fix

Set spark.executor.instances to the number of executors your workload needs, or use dynamic allocation.


## Applies to

Spark versions: 2.4, 3.x, 4.x

## Related keys

[`spark.executor.instances`](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties)

[Official Spark documentation](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties)
