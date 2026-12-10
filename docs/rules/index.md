---
title: "Linter Rules"
---

# Linter Rules

The config linter checks Spark configuration for common misconfigurations. Rules are version-aware (Spark 2.4, 3.x, 4.x) and severity-graded.

**14 rules** across 3 severity levels.

## Severity Levels

| Level | Meaning |
|-------|---------|
| <Badge type="danger" text="error" /> | Will cause job failure or K8s pod rejection |
| <Badge type="warning" text="warning" /> | Likely to cause performance problems or OOMKilled pods |
| <Badge type="info" text="info" /> | Suggestion for better behaviour or explicitness |

## Errors

| Rule | Summary |
|------|--------|
| [Dynamic Allocation Without Shuffle Tracking](./dynamic-no-shuffle) | Dynamic allocation without shuffle protection kills executors that hold shuffle data. |
| [Off-Heap Without Size](./offheap-no-size) | Off-heap memory enabled but spark.memory.offHeap.size is not set or zero. |
| [CPU Request Exceeds Limit](./cores-exceed-limit) | CPU request exceeding the limit causes K8s to reject the pod. |

## Warnings

| Rule | Summary |
|------|--------|
| [Property Not Available in Version](./property-not-in-version) | Flags Spark config properties used in a version where they do not exist. |
| [Executor Cores Too High](./cores-too-high) | Executor cores above 5 increase GC pressure and reduce parallelism. |
| [Memory Overhead Too Low](./overhead-too-low) | Memory overhead below 10% of executor memory risks OOMKilled pods. |
| [Memory Overhead Too High](./overhead-too-high) | Memory overhead above 50% of executor memory is likely wasteful. |
| [PySpark / R Overhead Below Default](./pyspark-low-overhead) | Non-JVM jobs need higher memory overhead for Python or R worker processes. |
| [Single Executor](./single-executor) | Only 1 executor configured — parallelism is limited to spark.executor.cores. |
| [Shuffle Partitions Too Low](./shuffle-partitions-low) | Shuffle partition count below total cores leaves cores idle during shuffles. |
| [Shuffle Partitions Too High](./shuffle-partitions-high) | Very high shuffle partition counts relative to total cores add scheduling overhead. |

## Info

| Rule | Summary |
|------|--------|
| [Decommission Not Enabled](./no-decommission) | Graceful executor decommissioning prevents data loss during scale-down. |
| [No Driver Memory Set](./no-driver-memory) | Driver memory defaults to 1g when not set explicitly. |
| [No CPU Request Cores Set](./no-request-cores) | spark.kubernetes.executor.request.cores is not set; K8s uses spark.executor.cores as the CPU request. |

## Auto-Fix

Some rules include a suggested fix (a config property and value). The calculator UI and console show an "Apply fix" button that sets the property in the config textarea.
