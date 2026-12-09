# Verification Status

This document lists every claim Tuyere makes about Apache Spark behavior and whether it has been verified against the official Spark documentation.

## Verified

These properties and behaviors are confirmed in the official Spark docs:

| Claim | Source |
|-------|--------|
| Memory overhead default factor is 0.1 for JVM, 0.4 for non-JVM | [Spark 4.0 Config](https://spark.apache.org/docs/4.0.0/configuration.html#application-properties) |
| Minimum memory overhead is 384 MiB | [Spark 4.0 Config](https://spark.apache.org/docs/4.0.0/configuration.html#application-properties) |
| Pod memory = executor_memory + overhead + off_heap + pyspark_memory | [Spark 4.0 K8s](https://spark.apache.org/docs/4.0.0/running-on-kubernetes.html#container-spec) |
| Spark 4.0 supports Java 17 and 21 | [Spark 4.0 Downloading](https://spark.apache.org/docs/4.0.0/#downloading) |
| Docker image uses Debian slim (not Alpine) because Spark's JVM and native Hadoop libs require glibc | Standard JVM requirement; Alpine uses musl |
| spark-submit version in the control-plane image should match the Spark version used in job images | [Spark on K8s](https://spark.apache.org/docs/4.0.0/running-on-kubernetes.html) — version mismatch can cause protocol errors |
| `spark.kubernetes.memoryOverheadFactor` available since 2.4.0 | [Spark 2.4 K8s](https://archive.apache.org/dist/spark/docs/2.4.0/running-on-kubernetes.html#spark-properties) |
| `spark.dynamicAllocation.shuffleTracking.enabled` available since 3.0.0 | [Spark 3.5 Config](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#dynamic-allocation) |
| `spark.decommission.enabled` available since 3.1.0 | [Spark 3.5 Config](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#spark-properties) |
| `spark.kubernetes.executor.decommissionLabel` available since 3.3.0 | [Spark 3.5 K8s](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties) |
| Dynamic allocation on K8s not available in Spark 2.4 | [Spark 2.4 K8s](https://archive.apache.org/dist/spark/docs/2.4.0/running-on-kubernetes.html) |
| Per-role overhead factor available since Spark 3.3 | [Spark 3.5 Config](https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties) |
| `spark.executor.minMemoryOverhead` property added in Spark 4.x | [Spark 4.0 Config](https://spark.apache.org/docs/4.0.0/configuration.html#application-properties) |
| `spark.driver.request.cores` available since Spark 3.0 | [Spark 3.5 K8s](https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties) |

## Unverified

These properties have `unverified: true` in the property registry. The exact Spark version they were introduced in could not be confirmed in the docs:

| Property | Claimed Since | Note |
|----------|---------------|------|
| `spark.kubernetes.decommission.script` | 3.2.0 | Decommission script path; version based on community references, not found in official changelog |
| `spark.kubernetes.executor.rollInterval` | 3.3.0 | Executor rolling restart interval; version based on JIRA tickets, not confirmed in release notes |
| `spark.executor.memoryOverheadFactor` | 3.3.0 | Per-executor overhead factor (vs global); version inferred from related SPARK JIRAs |

If you can confirm or correct any of these, please [open an issue](https://github.com/AnvarSh1/tuyere/issues/new).

## Heuristics

These linter rules are based on community best practices, not official Spark documentation. They are labelled "Rule of thumb, not from the Spark docs" in the UI:

| Rule | Claim | Rationale |
|------|-------|-----------|
| `cores-too-high` | Executor cores above 5 increase GC pressure | Widely cited in Spark tuning guides (Cloudera, Databricks blog posts). No official Spark docs state this limit. |
| `no-driver-memory` | Suggests 2g as starting driver memory | The 2g suggestion is a common starting point, not an official recommendation. Spark defaults to 1g. |
| `shuffle-partitions-low` | Shuffle partitions should be ≥ 2× total cores | Community rule of thumb for balanced parallelism. AQE can only coalesce, not split. |
| `shuffle-partitions-high` | Very high partition counts cause scheduler overhead | Community observation. No official Spark docs quantify the threshold. |

## Kubernetes RBAC

| Claim | Source |
|-------|--------|
| Spark driver SA needs create on pods, services, configmaps | [Spark 4.0 K8s Prerequisites](https://spark.apache.org/docs/4.0.0/running-on-kubernetes.html#prerequisites) — "must be allowed to create pods, services and configmaps" |
| A namespace-scoped Role is sufficient (driver creates executors in same namespace) | [Spark 4.0 K8s RBAC](https://spark.apache.org/docs/4.0.0/running-on-kubernetes.html#rbac) — "sufficient privileges within the namespace" |
| Control plane needs get/list/watch/delete pods, get pods/log, create pods/portforward | Derived from control plane code (tracker, log streaming, Spark UI proxy). Not from Spark docs. |
| Control plane and driver need `patch` on pods, services, configmaps | Spark 4.0 uses fabric8 server-side apply (PATCH with fieldManager). Verified in CI: without `patch`, spark-submit fails with 403 on service PATCH. |
| PersistentVolumeClaims not included in default RBAC | Spark docs do not list PVC permissions as a requirement for the submitter. Some workloads may need them (e.g., shuffle data on PVCs); add manually if needed. |
| spark-submit inside a pod needs CA cert and token for K8s API auth | [Spark 4.0 K8s Auth](https://spark.apache.org/docs/4.0.0/running-on-kubernetes.html#rbac) — `spark.kubernetes.authenticate.submission.caCertFile` and `oauthTokenFile` point to the mounted service account credentials |

## Cloud Presets

Node allocatable resources in presets are **estimates** based on typical EKS/AKS/GKE kubelet and system-reserved defaults. Actual allocatable resources vary by:

- Kubernetes version
- Cloud provider and region
- DaemonSets running on the node (logging agents, CNI, etc.)
- Custom kubelet configuration

Always verify with `kubectl describe node` on your cluster. The presets are a starting point, not authoritative values.

## Cost Estimation

Cost calculations use user-provided $/hr values. Tuyere does not embed, fetch, or assume any cloud pricing. Spot savings percentages are simple arithmetic on the user's inputs.
