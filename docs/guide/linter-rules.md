# Linter Rules

The config linter checks Spark configuration for common misconfigurations. Rules are version-aware (Spark 2.4, 3.x, 4.x) and severity-graded.

## Severity Levels

| Level | Meaning |
|-------|---------|
| **error** | Will cause job failure or K8s pod rejection |
| **warning** | Likely to cause performance problems or OOMKilled pods |
| **info** | Suggestion for better behavior or explicitness |

## Rules

### Version Compatibility

**Severity**: warning

Flags properties used in a Spark version where they don't exist. The property will be silently ignored, which can mask configuration intent (e.g., setting `spark.decommission.enabled` on Spark 2.4 does nothing).

Properties with unverified introduction versions are labelled. See [Verification Status](/VERIFY).

### Executor Cores Too High

**Severity**: warning | **Type**: heuristic

Executor cores above 5 increase GC pressure and reduce parallelism. This is a widely cited community rule of thumb (Cloudera, Databricks), not an official Spark recommendation. Consider 4-5 cores per executor.

### Memory Overhead Too Low

**Severity**: warning

Memory overhead below 10% of executor memory risks OOMKilled pods. Spark's default is `max(384 MiB, 10% of executor memory)`.

### Memory Overhead Too High

**Severity**: warning

Memory overhead above 50% of executor memory is likely wasteful unless using heavy off-heap allocations or PySpark UDFs.

### PySpark / R Overhead Below Default

**Severity**: warning

For non-JVM jobs, Spark defaults `memoryOverheadFactor` to 0.40. A lower value risks OOMKilled pods from Python/R worker memory.

### Dynamic Allocation Without Shuffle Tracking

**Severity**: error

Dynamic allocation without shuffle service or shuffle tracking causes executors with shuffle data to be killed, triggering expensive recomputation. Enable `spark.dynamicAllocation.shuffleTracking.enabled` (Spark 3.x+).

### Decommission Not Enabled

**Severity**: info

Suggests enabling `spark.decommission.enabled` for graceful executor shutdown on Kubernetes. Prevents data loss during scale-down. Available since Spark 3.1.

### Single Executor

**Severity**: warning

Only 1 executor instance configured. Parallelism will be limited to `spark.executor.cores`.

### No Driver Memory

**Severity**: info | **Type**: heuristic

Driver memory not set (defaults to 1g). Suggests setting explicitly, especially with large `collect()` or broadcast joins. The 2g suggestion is a common starting point, not an official recommendation.

### Off-Heap Without Size

**Severity**: error

Off-heap memory enabled but `spark.memory.offHeap.size` is not set or zero. Spark will fail to allocate off-heap memory.

### CPU Request vs Limit Mismatch

**Severity**: error or warning

- **Error**: `request.cores` exceeds `limit.cores` — K8s will reject the pod
- **Error**: `executor.cores` exceeds `limit.cores` without `request.cores` set — same rejection
- **Warning**: `executor.cores` exceeds `limit.cores` but `request.cores` is within — pods run but are CPU-throttled

### Shuffle Partitions Too Low

**Severity**: warning | **Type**: heuristic

`spark.sql.shuffle.partitions` below total executor cores means some cores idle during shuffles. AQE can only reduce partitions, not add them.

### Shuffle Partitions Too High

**Severity**: info or warning | **Type**: heuristic

Very high shuffle partition counts relative to total cores cause scheduler overhead. Community observation; no official Spark docs quantify the threshold.

## Auto-Fix

Some rules include a suggested fix (a config property and value). The calculator UI and console show an "Apply fix" button that sets the property in the config textarea.
