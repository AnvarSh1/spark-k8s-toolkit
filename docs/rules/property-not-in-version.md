---
title: "Property Not Available in Version"
---

# Property Not Available in Version <Badge type="warning" text="warning" />

**Rule ID:** `property-not-in-version`

Flags Spark config properties used in a version where they do not exist.

## What it detects

Spark silently ignores properties it does not recognise. Setting a property that was introduced in a later version has no effect and masks the intent of the configuration. The job runs without the expected behaviour, and no error is reported.

**Example config that triggers this rule:**

```properties
spark.decommission.enabled  true
```

## How to fix

Remove the property or upgrade to a Spark version that supports it.


## Applies to

Spark versions: 2.4, 3.x, 4.x

## Related keys

[`spark.kubernetes.memoryOverheadFactor`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties) · [`spark.decommission.enabled`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties) · [`spark.dynamicAllocation.shuffleTracking.enabled`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)

[Official Spark documentation](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)
