---
title: "Off-Heap Without Size"
---

# Off-Heap Without Size <Badge type="danger" text="error" />

**Rule ID:** `offheap-no-size`

Off-heap memory enabled but spark.memory.offHeap.size is not set or zero.

## What it detects

When spark.memory.offHeap.enabled is true, Spark tries to allocate off-heap memory from the configured size. With the size at zero or unset, the allocation fails and the executor crashes on the first operation that uses off-heap memory.

**Example config that triggers this rule:**

```properties
spark.memory.offHeap.enabled  true
```

## How to fix

Set spark.memory.offHeap.size to the amount of off-heap memory needed (e.g. 1g).

**Before:**

```properties
spark.memory.offHeap.enabled  true
```

**After:**

```properties
spark.memory.offHeap.enabled  true
spark.memory.offHeap.size  1g
```


## Applies to

Spark versions: 2.4, 3.x, 4.x

## Related keys

[`spark.memory.offHeap.enabled`](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties) · [`spark.memory.offHeap.size`](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties)

[Official Spark documentation](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties)
