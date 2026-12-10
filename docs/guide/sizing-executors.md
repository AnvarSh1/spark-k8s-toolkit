# Sizing Executors for a Node Type

This walkthrough sizes Spark executors for an **AWS m5.2xlarge** (8 vCPU, 32 GiB RAM) running on EKS. The same method works for any instance type — swap the numbers and the formulas still apply.

## 1. Find allocatable resources

Kubernetes reserves some CPU and memory for the kubelet, OS, and system pods. On EKS, a typical m5.2xlarge offers:

| Resource | Spec | Allocatable |
|----------|------|-------------|
| CPU | 8 vCPU | ~7.92 vCPU |
| Memory | 32,768 MiB | ~31,484 MiB |

These numbers come from `kubectl describe node` on a running cluster. The Tuyere calculator includes the `m5.2xlarge` preset with these values.

## 2. Choose executor cores and target packing

The packing formula takes the minimum of CPU-fit and memory-fit:

```
executors_per_node = min(
  floor(allocatable_cpu / executor_cores),
  floor(allocatable_memory / pod_memory)
)
```

Both constraints must be satisfied. On an m5.2xlarge with 7.92 allocatable vCPU:

| Cores | Max by CPU |
|-------|-----------|
| 2 | floor(7.92/2) = 3 |
| 3 | floor(7.92/3) = 2 |
| 4 | floor(7.92/4) = 1 |
| 5 | floor(7.92/5) = 1 |

With 4+ cores, only 1 executor fits per node by CPU — even if memory would allow 2. To pack **2 executors**, use **3 cores**. The community rule of thumb caps cores at 5 (see [cores-too-high](/rules/cores-too-high)); 3 is well within that.

## 3. Size executor memory

With 3 cores and 2 executors target:

```
available_memory_per_executor = floor(31,484 / 2) = 15,742 MiB
```

Memory overhead (JVM, default 10%):

```
pod_memory = executor_memory + max(384, 0.10 × executor_memory)
15,742 ≥ executor_memory × 1.10
executor_memory ≤ floor(15,742 / 1.10) = 14,311 MiB
```

Round to **13g** (13,312 MiB) for a clean number with headroom:

```
overhead = max(384, 0.10 × 13,312) = 1,332 MiB
pod_memory = 13,312 + 1,332 = 14,644 MiB
2 × 14,644 = 29,288 MiB ≤ 31,484 ✓
2 × 3 cores = 6 ≤ 7.92 ✓
```

## 4. Check the numbers

Use the Tuyere calculator:

```bash
tuyere --preset m5.2xlarge --cores 3 --executor-memory 13312
```

Expected output:

| Metric | Value |
|--------|-------|
| Memory Overhead | 1,332 MiB |
| Pod Memory Request | 14,644 MiB |
| Executors per Node | 2 |
| Wasted CPU | 1.92 vCPU |
| Wasted Memory | 2,196 MiB |

The wasted CPU (1.92 of 7.92 = 24%) is a trade-off for getting 2 executors. Each executor runs 3 concurrent tasks.

## 5. Alternative: 3 smaller executors

Use 2 cores per executor for tighter CPU packing:

```
executors_by_cpu = floor(7.92 / 2) = 3
memory_per_executor = floor(31,484 / 3) = 10,494 MiB
executor_memory = floor(10,494 / 1.10) = 9,540 MiB → round to 9g (9,216 MiB)

overhead = max(384, 922) = 922 MiB
pod = 9,216 + 922 = 10,138 MiB
3 × 10,138 = 30,414 ≤ 31,484 ✓
3 × 2 = 6 ≤ 7.92 ✓
```

Verify: `tuyere --preset m5.2xlarge --cores 2 --executor-memory 9216`

Trade-off: same 6 task slots (3×2 vs 2×3), but each executor has less memory. Pick 3-core executors when tasks need more heap (joins, caches); pick 2-core when memory pressure is low.

## 6. Alternative: 1 large executor

With 4 cores, only 1 executor fits by CPU. It gets the full node:

```
executor_memory = floor(31,484 / 1.10) = 28,621 MiB → 28g

overhead = max(384, 0.10 × 28,672) = 2,868 MiB
pod = 28,672 + 2,868 = 31,540 MiB — over 31,484 ❌
```

Adjust to **26g** (26,624 MiB):

```
overhead = max(384, 2,663) = 2,663 MiB
pod = 26,624 + 2,663 = 29,287 MiB ≤ 31,484 ✓
```

Verify: `tuyere --preset m5.2xlarge --cores 4 --executor-memory 26624`

This gives 4 task slots per node with maximum memory per task. Good for memory-heavy workloads, but only 1 executor means no executor-level fault tolerance per node.

## 7. PySpark adjustment

For PySpark jobs, the default overhead factor is 0.40 (not 0.10). With 3 cores and 2 executors:

```
executor_memory ≤ floor(15,742 / 1.40) = 11,244 MiB → round to 10g (10,240 MiB)

overhead = max(384, 0.40 × 10,240) = 4,096 MiB
pod = 10,240 + 4,096 = 14,336 MiB
2 × 14,336 = 28,672 ≤ 31,484 ✓
```

Verify: `tuyere --preset m5.2xlarge --cores 3 --executor-memory 10240 --job-type pyspark`

## Summary

| Config | Cores | Memory | Executors/Node | Pod Memory | Task Slots |
|--------|-------|--------|---------------|------------|------------|
| JVM (balanced) | 3 | 13g | 2 | 14,644 MiB | 6 |
| JVM (small) | 2 | 9g | 3 | 10,138 MiB | 6 |
| JVM (large) | 4 | 26g | 1 | 29,287 MiB | 4 |
| PySpark | 3 | 10g | 2 | 14,336 MiB | 6 |

The formulas behind these numbers are documented in [Formulas](/guide/formulas). The linter flags common mistakes automatically — see [Linter Rules](/rules/).
