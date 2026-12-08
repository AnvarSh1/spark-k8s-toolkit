from __future__ import annotations

from spark_k8s_toolkit.types import LintFinding


def _get_int(config: dict[str, str], key: str) -> int | None:
    val = config.get(key)
    if val is None:
        return None
    val = val.strip().lower().rstrip("m").rstrip("g")
    try:
        return int(val)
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


def _is_power_of_2(n: int) -> bool:
    return n > 0 and (n & (n - 1)) == 0


DOCS_BASE = "https://archive.apache.org/dist/spark/docs/3.5.0"
K8S_DOCS = f"{DOCS_BASE}/running-on-kubernetes.html#spark-properties"
CONFIG_DOCS = f"{DOCS_BASE}/configuration.html#application-properties"


def lint_config(config: dict[str, str]) -> list[LintFinding]:
    findings: list[LintFinding] = []

    executor_cores = _get_int(config, "spark.executor.cores")
    executor_memory = _get_memory_mib(config, "spark.executor.memory")
    overhead = _get_memory_mib(config, "spark.executor.memoryOverhead")
    off_heap_enabled = _get_bool(config, "spark.memory.offHeap.enabled")
    off_heap_size = _get_memory_mib(config, "spark.memory.offHeap.size")
    dynamic_enabled = _get_bool(config, "spark.dynamicAllocation.enabled")
    shuffle_service = _get_bool(config, "spark.shuffle.service.enabled")
    shuffle_tracking = _get_bool(config, "spark.dynamicAllocation.shuffleTracking.enabled")
    decommission = _get_bool(config, "spark.decommission.enabled")
    executor_instances = _get_int(config, "spark.executor.instances")
    driver_memory = _get_memory_mib(config, "spark.driver.memory")
    pyspark_memory = _get_memory_mib(config, "spark.executor.pyspark.memory")
    request_cores = config.get("spark.kubernetes.executor.request.cores")

    # Rule: executor cores > 5
    if executor_cores is not None and executor_cores > 5:
        findings.append(LintFinding(
            rule="cores-too-high",
            severity="warning",
            message=f"Executor cores set to {executor_cores}. Values above 5 increase GC pressure and reduce parallelism. Consider 4-5 cores per executor.",
            property_name="spark.executor.cores",
            docs_url=K8S_DOCS,
        ))

    # Rule: executor memory not power-of-2 friendly
    if executor_memory is not None:
        gib = executor_memory / 1024
        if not _is_power_of_2(executor_memory) and not _is_power_of_2(int(gib)) and gib != int(gib):
            findings.append(LintFinding(
                rule="memory-not-aligned",
                severity="info",
                message=f"Executor memory ({executor_memory} MiB) is not a common power-of-2 size. Consider 4096m, 8192m, 16384m etc. for better node packing.",
                property_name="spark.executor.memory",
                docs_url=K8S_DOCS,
            ))

    # Rule: overhead too low
    if executor_memory is not None and overhead is not None:
        ratio = overhead / executor_memory
        if ratio < 0.10:
            findings.append(LintFinding(
                rule="overhead-too-low",
                severity="warning",
                message=f"Memory overhead ({overhead} MiB) is {ratio:.0%} of executor memory. Below 10% risks OOMKilled pods. Spark default is max(384 MiB, 10%).",
                property_name="spark.executor.memoryOverhead",
                docs_url=K8S_DOCS,
            ))

    # Rule: overhead too high
    if executor_memory is not None and overhead is not None:
        ratio = overhead / executor_memory
        if ratio > 0.50:
            findings.append(LintFinding(
                rule="overhead-too-high",
                severity="warning",
                message=f"Memory overhead ({overhead} MiB) is {ratio:.0%} of executor memory. Above 50% is likely wasteful unless using heavy off-heap or PySpark UDFs.",
                property_name="spark.executor.memoryOverhead",
                docs_url=K8S_DOCS,
            ))

    # Rule: dynamic allocation without shuffle tracking
    if dynamic_enabled is True:
        has_shuffle = (shuffle_service is True) or (shuffle_tracking is True)
        if not has_shuffle:
            findings.append(LintFinding(
                rule="dynamic-no-shuffle",
                severity="error",
                message="Dynamic allocation enabled without shuffle service or shuffle tracking. Executors with shuffle data will be killed, causing recomputation. Enable spark.dynamicAllocation.shuffleTracking.enabled (Spark 3.x+).",
                property_name="spark.dynamicAllocation.shuffleTracking.enabled",
                docs_url=K8S_DOCS,
            ))

    # Rule: missing decommissioning on K8s
    if dynamic_enabled is True and decommission is not True:
        findings.append(LintFinding(
            rule="no-decommission",
            severity="info",
            message="Consider enabling spark.decommission.enabled for graceful executor shutdown on Kubernetes. Prevents data loss during scale-down.",
            property_name="spark.decommission.enabled",
            docs_url=K8S_DOCS,
        ))

    # Rule: executor instances = 1
    if executor_instances is not None and executor_instances == 1 and dynamic_enabled is not True:
        findings.append(LintFinding(
            rule="single-executor",
            severity="warning",
            message="Only 1 executor instance configured. This is often a mistake — parallelism will be limited to spark.executor.cores.",
            property_name="spark.executor.instances",
            docs_url=CONFIG_DOCS,
        ))

    # Rule: driver memory not set
    if driver_memory is None and "spark.driver.memory" not in config:
        findings.append(LintFinding(
            rule="no-driver-memory",
            severity="info",
            message="Driver memory not set, defaults to 1g. Set explicitly for predictable behavior, especially with large collect() or broadcast joins.",
            property_name="spark.driver.memory",
            docs_url=CONFIG_DOCS,
        ))

    # Rule: PySpark without adequate overhead
    if pyspark_memory is not None and overhead is None:
        findings.append(LintFinding(
            rule="pyspark-no-overhead",
            severity="warning",
            message="PySpark memory set but no explicit memoryOverhead. Python workers use off-heap memory — consider setting overhead to 40% (overhead factor 0.4) to avoid OOMKilled.",
            property_name="spark.executor.memoryOverhead",
            docs_url=K8S_DOCS,
        ))

    # Rule: off-heap enabled without size
    if off_heap_enabled is True and (off_heap_size is None or off_heap_size == 0):
        findings.append(LintFinding(
            rule="offheap-no-size",
            severity="error",
            message="Off-heap memory enabled but spark.memory.offHeap.size is not set or zero. Spark will fail to allocate off-heap memory.",
            property_name="spark.memory.offHeap.size",
            docs_url=CONFIG_DOCS,
        ))

    # Rule: no request.cores on K8s
    if request_cores is None and executor_cores is not None:
        findings.append(LintFinding(
            rule="no-request-cores",
            severity="info",
            message="spark.kubernetes.executor.request.cores not set. Without it, K8s uses spark.executor.cores as the CPU request, which may cause fractional requests or over-provisioning.",
            property_name="spark.kubernetes.executor.request.cores",
            docs_url=K8S_DOCS,
        ))

    return findings


def parse_spark_config(text: str) -> dict[str, str]:
    config: dict[str, str] = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or line.startswith("//"):
            continue
        # Handle key=value, key value, key: value
        for sep in ("=", ":", " ", "\t"):
            idx = line.find(sep)
            if idx > 0:
                key = line[:idx].strip().strip('"').strip("'")
                val = line[idx + 1:].strip().strip('"').strip("'")
                if key.startswith("spark."):
                    config[key] = val
                break
    return config
