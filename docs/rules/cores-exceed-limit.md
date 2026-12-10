---
title: "CPU Request Exceeds Limit"
---

# CPU Request Exceeds Limit <Badge type="danger" text="error" />

**Rule ID:** `cores-exceed-limit`

CPU request exceeding the limit causes K8s to reject the pod.

## What it detects

Kubernetes requires that a container resource request does not exceed its limit. If spark.kubernetes.executor.request.cores (or the implicit request from spark.executor.cores) is higher than spark.kubernetes.executor.limit.cores, the API server rejects the pod spec and the executor never starts.

**Example config that triggers this rule:**

```properties
spark.executor.cores  8
spark.kubernetes.executor.limit.cores  4
```

## How to fix

Set request.cores to be at most limit.cores, or remove the limit.

**Before:**

```properties
spark.executor.cores  8
spark.kubernetes.executor.limit.cores  4
```

**After:**

```properties
spark.executor.cores  4
spark.kubernetes.executor.limit.cores  4
```


## Applies to

Spark versions: 2.4, 3.x, 4.x

## Related keys

[`spark.kubernetes.executor.request.cores`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties) · [`spark.kubernetes.executor.limit.cores`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties) · [`spark.executor.cores`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)

[Official Spark documentation](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)
