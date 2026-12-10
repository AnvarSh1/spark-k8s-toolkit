---
title: "No CPU Request Cores Set"
---

# No CPU Request Cores Set <Badge type="info" text="info" />

**Rule ID:** `no-request-cores`

spark.kubernetes.executor.request.cores is not set; K8s uses spark.executor.cores as the CPU request.

## What it detects

On Kubernetes, the CPU request determines scheduling and resource guarantees. When request.cores is unset, Spark uses executor.cores as the pod CPU request. Setting request.cores separately lets you over-provision CPU (request < executor.cores) for burstable workloads, or under-provision for guaranteed QoS.

**Example config that triggers this rule:**

```properties
spark.executor.cores  4
```

## How to fix

Set spark.kubernetes.executor.request.cores if you want the pod CPU request to differ from spark.executor.cores.


## Applies to

Spark versions: 2.4, 3.x, 4.x

## Related keys

[`spark.kubernetes.executor.request.cores`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties) · [`spark.executor.cores`](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)

[Official Spark documentation](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties)
