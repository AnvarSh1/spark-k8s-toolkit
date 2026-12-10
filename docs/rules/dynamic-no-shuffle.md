---
title: "Dynamic Allocation Without Shuffle Tracking"
---

# Dynamic Allocation Without Shuffle Tracking <Badge type="danger" text="error" />

**Rule ID:** `dynamic-no-shuffle`

Dynamic allocation without shuffle protection kills executors that hold shuffle data.

## What it detects

When dynamic allocation scales down, it can remove executors that still hold shuffle output. Without shuffle tracking or an external shuffle service, the upstream stages must recompute their output, multiplying job runtime. On Kubernetes, where there is no external shuffle service by default, shuffle tracking is the standard protection.

**Example config that triggers this rule:**

```properties
spark.dynamicAllocation.enabled  true
```

## How to fix

Enable spark.dynamicAllocation.shuffleTracking.enabled (Spark 3.x and later).

**Before:**

```properties
spark.dynamicAllocation.enabled  true
```

**After:**

```properties
spark.dynamicAllocation.enabled  true
spark.dynamicAllocation.shuffleTracking.enabled  true
```


## Applies to

Spark versions: 3.x, 4.x

## Related keys

[`spark.dynamicAllocation.enabled`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties) · [`spark.dynamicAllocation.shuffleTracking.enabled`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties) · [`spark.shuffle.service.enabled`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)

[Official Spark documentation](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)
