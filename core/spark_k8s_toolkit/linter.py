from __future__ import annotations

from dataclasses import dataclass

from spark_k8s_toolkit.types import LintFinding, SparkVersion


@dataclass(frozen=True)
class PropertyInfo:
    name: str
    since_version: str
    docs_url: str
    unverified: bool = False


PROPERTY_REGISTRY: list[PropertyInfo] = [
    PropertyInfo(
        name="spark.kubernetes.memoryOverheadFactor",
        since_version="2.4.0",
        docs_url="https://archive.apache.org/dist/spark/docs/2.4.0/running-on-kubernetes.html#spark-properties",
    ),
    PropertyInfo(
        name="spark.kubernetes.decommission.script",
        since_version="3.2.0",
        docs_url="https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties",
        unverified=True,
    ),
    PropertyInfo(
        name="spark.kubernetes.executor.decommissionLabel",
        since_version="3.3.0",
        docs_url="https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties",
    ),
    PropertyInfo(
        name="spark.kubernetes.executor.rollInterval",
        since_version="3.3.0",
        docs_url="https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties",
        unverified=True,
    ),
    PropertyInfo(
        name="spark.dynamicAllocation.shuffleTracking.enabled",
        since_version="3.0.0",
        docs_url="https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#dynamic-allocation",
    ),
    PropertyInfo(
        name="spark.decommission.enabled",
        since_version="3.1.0",
        docs_url="https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#spark-properties",
    ),
    PropertyInfo(
        name="spark.executor.memoryOverheadFactor",
        since_version="3.3.0",
        docs_url="https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties",
        unverified=True,
    ),
]

VERSION_THRESHOLDS: dict[str, str] = {
    "2.4": "2.4.0",
    "3.x": "3.5.0",
    "4.x": "4.0.0",
}

DOCS_URLS: dict[str, dict[str, str]] = {
    "2.4": {
        "k8s": "https://archive.apache.org/dist/spark/docs/2.4.0/running-on-kubernetes.html#spark-properties",
        "config": "https://archive.apache.org/dist/spark/docs/2.4.0/configuration.html#application-properties",
    },
    "3.x": {
        "k8s": "https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties",
        "config": "https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties",
    },
    "4.x": {
        "k8s": "https://spark.apache.org/docs/4.0.0/running-on-kubernetes.html#spark-properties",
        "config": "https://spark.apache.org/docs/4.0.0/configuration.html#application-properties",
    },
}


def _get_int(config: dict[str, str], key: str) -> int | None:
    val = config.get(key)
    if val is None:
        return None
    val = val.strip().lower().rstrip("m").rstrip("g")
    try:
        return int(val)
    except ValueError:
        return None


def _get_float(config: dict[str, str], key: str) -> float | None:
    val = config.get(key)
    if val is None:
        return None
    try:
        return float(val.strip())
    except ValueError:
        return None


def _get_memory_mib(config: dict[str, str], key: str) -> int | None:
    val = config.get(key)
    if val is None:
        return None
    val = val.strip().lower()
    try:
        if val.endswith("g"):
            return int(float(val[:-1]) * 1024)
        if val.endswith("m"):
            return int(val[:-1])
        if val.endswith("k"):
            return int(float(val[:-1]) / 1024)
        return int(val)
    except ValueError:
        return None


def _get_bool(config: dict[str, str], key: str) -> bool | None:
    val = config.get(key)
    if val is None:
        return None
    return val.strip().lower() == "true"


def _version_lt(a: str, b: str) -> bool:
    pa = [int(x) for x in a.split(".")]
    pb = [int(x) for x in b.split(".")]
    return pa < pb


def _docs(version: str, kind: str = "k8s") -> str:
    return DOCS_URLS.get(version, DOCS_URLS["3.x"])[kind]


JobType = str  # "jvm" | "pyspark" | "r"


def lint_config(
    config: dict[str, str],
    spark_version: str = "3.x",
    job_type: str = "jvm",
) -> list[LintFinding]:
    findings: list[LintFinding] = []

    executor_cores = _get_int(config, "spark.executor.cores")
    executor_memory = _get_memory_mib(config, "spark.executor.memory")
    overhead = _get_memory_mib(config, "spark.executor.memoryOverhead")
    overhead_factor = _get_float(config, "spark.executor.memoryOverheadFactor") or _get_float(config, "spark.kubernetes.memoryOverheadFactor")
    off_heap_enabled = _get_bool(config, "spark.memory.offHeap.enabled")
    off_heap_size = _get_memory_mib(config, "spark.memory.offHeap.size")
    dynamic_enabled = _get_bool(config, "spark.dynamicAllocation.enabled")
    shuffle_service = _get_bool(config, "spark.shuffle.service.enabled")
    shuffle_tracking = _get_bool(config, "spark.dynamicAllocation.shuffleTracking.enabled")
    decommission = _get_bool(config, "spark.decommission.enabled")
    executor_instances = _get_int(config, "spark.executor.instances")
    driver_memory = _get_memory_mib(config, "spark.driver.memory")
    request_cores = config.get("spark.kubernetes.executor.request.cores")
    limit_cores = _get_float(config, "spark.kubernetes.executor.limit.cores")
    request_cores_val = _get_float(config, "spark.kubernetes.executor.request.cores")
    shuffle_partitions = _get_int(config, "spark.sql.shuffle.partitions")
    max_executors = _get_int(config, "spark.dynamicAllocation.maxExecutors")
    aqe_enabled = _get_bool(config, "spark.sql.adaptive.enabled")

    version_threshold = VERSION_THRESHOLDS.get(spark_version, "3.5.0")

    # --- property-not-in-version ---
    for prop in PROPERTY_REGISTRY:
        if prop.name in config and _version_lt(version_threshold, prop.since_version):
            unverified = " (unverified)" if prop.unverified else ""
            findings.append(LintFinding(
                rule="property-not-in-version",
                severity="warning",
                message=f"{prop.name} was added in Spark {prop.since_version}{unverified} and is not available in Spark {spark_version}. It will be silently ignored.",
                property_name=prop.name,
                docs_url=prop.docs_url,
            ))

    # --- cores-too-high (heuristic) ---
    if executor_cores is not None and executor_cores > 5:
        findings.append(LintFinding(
            rule="cores-too-high",
            severity="warning",
            message=f"Executor cores set to {executor_cores}. Rule of thumb, not from the Spark docs: values above 5 increase GC pressure and reduce parallelism. Consider 4-5 cores per executor.",
            property_name="spark.executor.cores",
            docs_url=_docs(spark_version),
        ))

    # --- overhead-too-low ---
    if executor_memory is not None and overhead is not None:
        ratio = overhead / executor_memory
        if ratio < 0.10:
            findings.append(LintFinding(
                rule="overhead-too-low",
                severity="warning",
                message=f"Memory overhead ({overhead} MiB) is {ratio:.0%} of executor memory. Below 10% risks OOMKilled pods. Spark default is max(384 MiB, 10%).",
                property_name="spark.executor.memoryOverhead",
                docs_url=_docs(spark_version),
            ))

    # --- overhead-too-high ---
    if executor_memory is not None and overhead is not None:
        ratio = overhead / executor_memory
        if ratio > 0.50:
            findings.append(LintFinding(
                rule="overhead-too-high",
                severity="warning",
                message=f"Memory overhead ({overhead} MiB) is {ratio:.0%} of executor memory. Above 50% is likely wasteful unless using heavy off-heap or PySpark UDFs.",
                property_name="spark.executor.memoryOverhead",
                docs_url=_docs(spark_version),
            ))

    # --- pyspark-low-overhead ---
    if job_type in ("pyspark", "r") and executor_memory is not None:
        low = False
        if overhead_factor is not None and overhead_factor < 0.4:
            low = True
        elif overhead is not None and overhead < 0.4 * executor_memory:
            low = True
        if low:
            findings.append(LintFinding(
                rule="pyspark-low-overhead",
                severity="warning",
                message=f"For non-JVM jobs ({job_type}), Spark defaults memoryOverheadFactor to 0.40. The configured overhead is below that threshold, which risks OOMKilled pods from Python/R worker memory.",
                property_name="spark.executor.memoryOverheadFactor",
                docs_url=_docs(spark_version),
            ))

    # --- dynamic-no-shuffle ---
    if dynamic_enabled is True:
        has_shuffle = (shuffle_service is True) or (shuffle_tracking is True)
        if not has_shuffle:
            findings.append(LintFinding(
                rule="dynamic-no-shuffle",
                severity="error",
                message="Dynamic allocation enabled without shuffle service or shuffle tracking. Executors with shuffle data will be killed, causing recomputation. Enable spark.dynamicAllocation.shuffleTracking.enabled (Spark 3.x+).",
                property_name="spark.dynamicAllocation.shuffleTracking.enabled",
                docs_url=_docs(spark_version),
            ))

    # --- no-decommission ---
    if dynamic_enabled is True and decommission is not True:
        findings.append(LintFinding(
            rule="no-decommission",
            severity="info",
            message="Consider enabling spark.decommission.enabled for graceful executor shutdown on Kubernetes. Prevents data loss during scale-down.",
            property_name="spark.decommission.enabled",
            docs_url=_docs(spark_version),
        ))

    # --- single-executor ---
    if executor_instances is not None and executor_instances == 1 and dynamic_enabled is not True:
        findings.append(LintFinding(
            rule="single-executor",
            severity="warning",
            message="Only 1 executor instance configured. This is often a mistake — parallelism will be limited to spark.executor.cores.",
            property_name="spark.executor.instances",
            docs_url=_docs(spark_version, "config"),
        ))

    # --- no-driver-memory ---
    if driver_memory is None and "spark.driver.memory" not in config:
        findings.append(LintFinding(
            rule="no-driver-memory",
            severity="info",
            message="Driver memory not set, defaults to 1g. Set explicitly for predictable behavior, especially with large collect() or broadcast joins.",
            property_name="spark.driver.memory",
            docs_url=_docs(spark_version, "config"),
        ))

    # --- offheap-no-size ---
    if off_heap_enabled is True and (off_heap_size is None or off_heap_size == 0):
        findings.append(LintFinding(
            rule="offheap-no-size",
            severity="error",
            message="Off-heap memory enabled but spark.memory.offHeap.size is not set or zero. Spark will fail to allocate off-heap memory.",
            property_name="spark.memory.offHeap.size",
            docs_url=_docs(spark_version, "config"),
        ))

    # --- no-request-cores ---
    if request_cores is None and executor_cores is not None:
        findings.append(LintFinding(
            rule="no-request-cores",
            severity="info",
            message="spark.kubernetes.executor.request.cores sets the pod CPU request independently of spark.executor.cores. When unset, K8s uses spark.executor.cores as the CPU request.",
            property_name="spark.kubernetes.executor.request.cores",
            docs_url=_docs(spark_version),
        ))

    # --- cores-exceed-limit ---
    if limit_cores is not None:
        if request_cores_val is not None and request_cores_val > limit_cores:
            findings.append(LintFinding(
                rule="cores-exceed-limit",
                severity="error",
                message=f"spark.kubernetes.executor.request.cores ({request_cores_val}) exceeds spark.kubernetes.executor.limit.cores ({limit_cores}). The Kubernetes API server will reject the pod.",
                property_name="spark.kubernetes.executor.limit.cores",
                docs_url=_docs(spark_version),
            ))
        elif executor_cores is not None and executor_cores > limit_cores:
            if request_cores_val is not None and request_cores_val <= limit_cores:
                findings.append(LintFinding(
                    rule="cores-exceed-limit",
                    severity="warning",
                    message=f"spark.executor.cores ({executor_cores}) exceeds spark.kubernetes.executor.limit.cores ({limit_cores}), but request.cores ({request_cores_val}) is within the limit. Pods will run but executors with more task slots than CPU will be throttled.",
                    property_name="spark.kubernetes.executor.limit.cores",
                    docs_url=_docs(spark_version),
                ))
            else:
                findings.append(LintFinding(
                    rule="cores-exceed-limit",
                    severity="error",
                    message=f"spark.executor.cores ({executor_cores}) exceeds spark.kubernetes.executor.limit.cores ({limit_cores}). When request.cores is unset, Spark uses executor cores as the CPU request, so the Kubernetes API server will reject the pod.",
                    property_name="spark.kubernetes.executor.limit.cores",
                    docs_url=_docs(spark_version),
                ))

    # --- shuffle-partitions-low ---
    total_cores = None
    if executor_cores is not None:
        if executor_instances is not None:
            total_cores = executor_instances * executor_cores
        elif max_executors is not None:
            total_cores = max_executors * executor_cores

    if total_cores is not None and shuffle_partitions is not None and shuffle_partitions < total_cores:
        findings.append(LintFinding(
            rule="shuffle-partitions-low",
            severity="warning",
            message=f"spark.sql.shuffle.partitions ({shuffle_partitions}) is lower than total executor cores ({total_cores}). Some cores will be idle during shuffles. Note: adaptive query execution (AQE) can only reduce partitions, not add them.",
            property_name="spark.sql.shuffle.partitions",
            docs_url=_docs(spark_version, "config"),
        ))

    # --- shuffle-partitions-high (heuristic) ---
    if total_cores is not None and shuffle_partitions is not None and total_cores > 0:
        ratio = shuffle_partitions / total_cores
        if ratio > 20:
            aqe_available = spark_version in ("3.x", "4.x") and aqe_enabled is not False
            base_msg = (
                f"spark.sql.shuffle.partitions ({shuffle_partitions}) is {ratio:.0f}x total executor cores ({total_cores}). "
                "Rule of thumb, not from the Spark docs: very many small tasks add scheduling and driver overhead and may produce many small output files. "
                "This can be legitimate for very large shuffles — compare with your data size."
            )
            if aqe_available:
                aqe_note = " AQE coalesces small shuffle partitions by default in Spark 3.2+, so a high starting value may be fine."
            else:
                aqe_note = ""
            if ratio > 100:
                findings.append(LintFinding(
                    rule="shuffle-partitions-high",
                    severity="warning",
                    message=base_msg + aqe_note,
                    property_name="spark.sql.shuffle.partitions",
                    docs_url=_docs(spark_version, "config"),
                ))
            else:
                findings.append(LintFinding(
                    rule="shuffle-partitions-high",
                    severity="info",
                    message=base_msg + aqe_note,
                    property_name="spark.sql.shuffle.partitions",
                    docs_url=_docs(spark_version, "config"),
                ))

    return findings


def parse_spark_config(text: str) -> dict[str, str]:
    config: dict[str, str] = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or line.startswith("//"):
            continue
        for sep in ("=", ":", " ", "\t"):
            idx = line.find(sep)
            if idx > 0:
                key = line[:idx].strip().strip('"').strip("'")
                val = line[idx + 1:].strip().strip('"').strip("'")
                if key.startswith("spark."):
                    config[key] = val
                break
    return config


def detect_job_type_from_config(text: str) -> str | None:
    lower = text.lower()
    if "type: python" in lower or "type: pyspark" in lower:
        return "pyspark"
    if ".py" in lower and ("mainApplicationFile" in text or "main-application-file" in text):
        return "pyspark"
    return None
