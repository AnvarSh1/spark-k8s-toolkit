---
title: "Decommission Not Enabled"
---

# Decommission Not Enabled <Badge type="info" text="info" />

**Rule ID:** `no-decommission`

Graceful executor decommissioning prevents data loss during scale-down.

## What it detects

Without decommissioning, Kubernetes sends SIGKILL to scaled-down executor pods immediately. Any in-progress tasks or cached shuffle data are lost. Enabling spark.decommission.enabled gives the executor time to migrate its data and finish running tasks before it shuts down.

**Example config that triggers this rule:**

```properties
spark.dynamicAllocation.enabled  true
spark.dynamicAllocation.shuffleTracking.enabled  true
```

## How to fix

Set spark.decommission.enabled to true (available since Spark 3.1).

**Before:**

```properties
spark.dynamicAllocation.enabled  true
spark.dynamicAllocation.shuffleTracking.enabled  true
```

**After:**

```properties
spark.dynamicAllocation.enabled  true
spark.dynamicAllocation.shuffleTracking.enabled  true
spark.decommission.enabled  true
```


## Applies to

Spark versions: 3.x, 4.x

## Related keys

[`spark.decommission.enabled`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties) · [`spark.dynamicAllocation.enabled`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)

[Official Spark documentation](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)
