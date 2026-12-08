from __future__ import annotations

import math

from spark_k8s_toolkit.formatter import generate_config_snippet, generate_yaml_snippet
from spark_k8s_toolkit.types import (
    CalculatorInput,
    CostInput,
    CostResult,
    JobType,
    PackingResult,
    Recommendation,
    SparkVersion,
    Warning,
)
from spark_k8s_toolkit.versions import get_docs_url, get_version_info


def calculate_overhead(
    executor_memory_mib: int,
    job_type: JobType,
    spark_version: SparkVersion,
    explicit_overhead_mib: int | None = None,
    overhead_factor: float | None = None,
) -> int:
    if explicit_overhead_mib is not None:
        return explicit_overhead_mib

    info = get_version_info(spark_version)
    if job_type in ("pyspark", "r"):
        default_factor = info.default_non_jvm_overhead_factor
    else:
        default_factor = info.default_jvm_overhead_factor

    factor = overhead_factor if overhead_factor is not None else default_factor
    return max(info.min_overhead_mib, math.ceil(factor * executor_memory_mib))


def calculate_pod_memory(
    executor_memory_mib: int,
    overhead_mib: int,
    off_heap_mib: int = 0,
    pyspark_memory_mib: int = 0,
) -> int:
    return executor_memory_mib + overhead_mib + off_heap_mib + pyspark_memory_mib


def calculate_packing(
    allocatable_cpu_millicores: int,
    allocatable_memory_mib: int,
    executor_cores: int,
    pod_memory_mib: int,
) -> tuple[int, float, int]:
    if executor_cores <= 0 or pod_memory_mib <= 0:
        return 0, 0.0, 0

    executor_cpu_millicores = executor_cores * 1000
    executors_by_cpu = allocatable_cpu_millicores // executor_cpu_millicores
    executors_by_mem = allocatable_memory_mib // pod_memory_mib
    executors_per_node = min(executors_by_cpu, executors_by_mem)

    wasted_cpu_millicores = allocatable_cpu_millicores - (executors_per_node * executor_cpu_millicores)
    wasted_memory_mib = allocatable_memory_mib - (executors_per_node * pod_memory_mib)

    return executors_per_node, wasted_cpu_millicores / 1000, wasted_memory_mib


def calculate_nodes_needed(executor_count: int, executors_per_node: int) -> int:
    if executors_per_node <= 0:
        return 0
    return math.ceil(executor_count / executors_per_node)


def generate_warnings(inp: CalculatorInput, overhead_mib: int, executors_per_node: int, wasted_cpu: float, wasted_memory_mib: int) -> list[Warning]:
    warnings: list[Warning] = []
    info = get_version_info(inp.spark_version)
    docs_url = get_docs_url(inp.spark_version)

    if info.deprecated:
        warnings.append(Warning(
            message=f"{info.label} is deprecated and no longer recommended for production use.",
            severity="warning",
            docs_url=docs_url,
        ))

    if inp.job_type in ("pyspark", "r"):
        effective_factor = inp.executor.overhead_factor if inp.executor.overhead_factor is not None else info.default_non_jvm_overhead_factor
        if inp.executor.memory_overhead_mib is None and (inp.executor.overhead_factor is not None and inp.executor.overhead_factor < 0.4):
            warnings.append(Warning(
                message=f"Overhead factor {effective_factor} is below the recommended 0.4 for {inp.job_type} jobs. "
                        "PySpark/R jobs need extra memory for the Python/R process. Risk of OOMKill.",
                severity="error",
                docs_url=docs_url,
                property_name=info.overhead_factor_property,
            ))

    if overhead_mib < 384:
        warnings.append(Warning(
            message="Memory overhead is below 384 MiB (Spark's minimum). Risk of OOMKill.",
            severity="error",
            docs_url=docs_url,
            property_name="spark.executor.memoryOverhead",
        ))

    if inp.allocation_mode == "dynamic":
        if not info.has_dynamic_allocation_on_k8s:
            warnings.append(Warning(
                message=f"Dynamic allocation is not supported on Kubernetes in {info.label}. It was listed as Future Work in the docs.",
                severity="error",
                docs_url=docs_url,
            ))
        elif not info.shuffle_tracking_enabled_by_default:
            warnings.append(Warning(
                message="Dynamic allocation on Kubernetes requires shuffle tracking. "
                        "Set spark.dynamicAllocation.shuffleTracking.enabled=true, "
                        "because Kubernetes has no external shuffle service.",
                severity="warning",
                docs_url=docs_url,
                property_name=info.shuffle_tracking_property,
            ))

    if executors_per_node == 0:
        warnings.append(Warning(
            message="No executors fit on this node. The executor pod is larger than node allocatable resources.",
            severity="error",
            docs_url=docs_url,
        ))
    else:
        alloc_cpu = inp.node.allocatable_cpu if inp.node.allocatable_cpu is not None else inp.node.vcpu
        alloc_mem = inp.node.allocatable_memory_mib if inp.node.allocatable_memory_mib is not None else inp.node.memory_mib
        cpu_waste_pct = (wasted_cpu / alloc_cpu * 100) if alloc_cpu > 0 else 0
        mem_waste_pct = (wasted_memory_mib / alloc_mem * 100) if alloc_mem > 0 else 0

        if cpu_waste_pct > 25:
            warnings.append(Warning(
                message=f"CPU waste is {cpu_waste_pct:.0f}% per node. Consider adjusting executor cores for better packing.",
                severity="warning",
                docs_url=docs_url,
                property_name="spark.executor.cores",
            ))
        if mem_waste_pct > 25:
            warnings.append(Warning(
                message=f"Memory waste is {mem_waste_pct:.0f}% per node. Consider adjusting executor memory for better packing.",
                severity="warning",
                docs_url=docs_url,
                property_name="spark.executor.memory",
            ))

    return warnings


def suggest_better_packing(inp: CalculatorInput) -> Recommendation | None:
    alloc_cpu_mc = int((inp.node.allocatable_cpu if inp.node.allocatable_cpu is not None else inp.node.vcpu) * 1000)
    alloc_mem = inp.node.allocatable_memory_mib if inp.node.allocatable_memory_mib is not None else inp.node.memory_mib

    best = None
    best_waste_total = float("inf")

    for cores in range(1, min(alloc_cpu_mc // 1000, 16) + 1):
        target_executors = alloc_cpu_mc // (cores * 1000)
        if target_executors <= 0:
            continue

        target_mem_per_pod = alloc_mem // target_executors
        overhead = calculate_overhead(0, inp.job_type, inp.spark_version)
        min_executor_mem = overhead + 512
        if target_mem_per_pod < min_executor_mem:
            continue

        executor_mem = target_mem_per_pod - overhead - inp.executor.off_heap_mib - inp.executor.pyspark_memory_mib
        if executor_mem < 512:
            continue

        real_overhead = calculate_overhead(executor_mem, inp.job_type, inp.spark_version,
                                           overhead_factor=inp.executor.overhead_factor)
        pod_mem = calculate_pod_memory(executor_mem, real_overhead,
                                       inp.executor.off_heap_mib, inp.executor.pyspark_memory_mib)

        execs, w_cpu, w_mem = calculate_packing(alloc_cpu_mc, alloc_mem, cores, pod_mem)
        if execs <= 0:
            continue

        waste_total = (w_cpu * 1000) + w_mem
        if waste_total < best_waste_total:
            best_waste_total = waste_total
            best = Recommendation(
                executor_cores=cores,
                executor_memory_mib=executor_mem,
                executors_per_node=execs,
                wasted_cpu=w_cpu,
                wasted_memory_mib=w_mem,
                explanation=(
                    f"Use {cores} cores and {executor_mem} MiB memory per executor "
                    f"to fit {execs} executors per node with "
                    f"{w_cpu:.2f} vCPU and {w_mem} MiB memory wasted."
                ),
            )

    if best and best.executor_cores == inp.executor.cores and best.executor_memory_mib == inp.executor.memory_mib:
        return None

    return best


def build_explanation(inp: CalculatorInput, overhead_mib: int, pod_memory_mib: int,
                      executors_per_node: int, wasted_cpu: float, wasted_memory_mib: int) -> dict[str, str]:
    info = get_version_info(inp.spark_version)
    alloc_cpu = inp.node.allocatable_cpu if inp.node.allocatable_cpu is not None else inp.node.vcpu
    alloc_mem = inp.node.allocatable_memory_mib if inp.node.allocatable_memory_mib is not None else inp.node.memory_mib

    factor_desc = ""
    if inp.executor.memory_overhead_mib is not None:
        factor_desc = f"Explicit override: {inp.executor.memory_overhead_mib} MiB"
    else:
        factor = inp.executor.overhead_factor
        if factor is None:
            factor = info.default_non_jvm_overhead_factor if inp.job_type in ("pyspark", "r") else info.default_jvm_overhead_factor
        factor_desc = (
            f"max({info.min_overhead_mib} MiB, {factor} x {inp.executor.memory_mib} MiB) = "
            f"max({info.min_overhead_mib}, {math.ceil(factor * inp.executor.memory_mib)}) = {overhead_mib} MiB"
        )

    parts = [f"{inp.executor.memory_mib} (executor memory)", f"{overhead_mib} (overhead)"]
    if inp.executor.off_heap_mib:
        parts.append(f"{inp.executor.off_heap_mib} (off-heap)")
    if inp.executor.pyspark_memory_mib:
        parts.append(f"{inp.executor.pyspark_memory_mib} (pyspark.memory)")

    return {
        "overhead": f"Memory overhead = {factor_desc}. "
                    f"Docs: {info.docs_k8s_url}{info.docs_properties_anchor}",
        "pod_memory": f"Pod memory request = {' + '.join(parts)} = {pod_memory_mib} MiB",
        "packing": (
            f"Executors per node = min(floor({alloc_cpu} vCPU / {inp.executor.cores} cores), "
            f"floor({alloc_mem} MiB / {pod_memory_mib} MiB)) = "
            f"min({int(alloc_cpu * 1000) // (inp.executor.cores * 1000)}, {alloc_mem // pod_memory_mib}) = "
            f"{executors_per_node}"
        ),
        "waste": (
            f"Wasted per node: {wasted_cpu:.2f} vCPU, {wasted_memory_mib} MiB memory"
        ),
    }


def calculate_cost(
    packing: PackingResult,
    cost_input: CostInput,
    node_count: int,
) -> CostResult:
    if packing.executors_per_node <= 0:
        return CostResult(
            cost_per_node_hour=cost_input.node_price_per_hour,
            cost_per_executor_hour=0,
            total_node_hours=0,
            total_cost=0,
        )

    cost_per_executor_hour = cost_input.node_price_per_hour / packing.executors_per_node
    total_node_hours = node_count * cost_input.runtime_hours
    total_cost = total_node_hours * cost_input.node_price_per_hour

    spot_cost = None
    spot_savings_pct = None
    if cost_input.spot_price_per_hour is not None:
        spot_cost = total_node_hours * cost_input.spot_price_per_hour
        spot_savings_pct = ((total_cost - spot_cost) / total_cost * 100) if total_cost > 0 else 0

    recommended_total_cost = None
    recommended_savings_pct = None
    if packing.recommendation and packing.recommendation.executors_per_node > 0:
        executor_count = node_count * packing.executors_per_node
        rec_nodes = calculate_nodes_needed(executor_count, packing.recommendation.executors_per_node)
        recommended_total_cost = rec_nodes * cost_input.runtime_hours * cost_input.node_price_per_hour
        if total_cost > 0:
            recommended_savings_pct = (total_cost - recommended_total_cost) / total_cost * 100

    return CostResult(
        cost_per_node_hour=cost_input.node_price_per_hour,
        cost_per_executor_hour=cost_per_executor_hour,
        total_node_hours=total_node_hours,
        total_cost=total_cost,
        spot_cost=spot_cost,
        spot_savings_pct=spot_savings_pct,
        recommended_total_cost=recommended_total_cost,
        recommended_savings_pct=recommended_savings_pct,
    )


def calculate(inp: CalculatorInput) -> PackingResult:
    alloc_cpu_mc = int((inp.node.allocatable_cpu if inp.node.allocatable_cpu is not None else inp.node.vcpu) * 1000)
    alloc_mem = inp.node.allocatable_memory_mib if inp.node.allocatable_memory_mib is not None else inp.node.memory_mib

    overhead = calculate_overhead(
        inp.executor.memory_mib,
        inp.job_type,
        inp.spark_version,
        explicit_overhead_mib=inp.executor.memory_overhead_mib,
        overhead_factor=inp.executor.overhead_factor,
    )

    pod_mem = calculate_pod_memory(
        inp.executor.memory_mib, overhead,
        inp.executor.off_heap_mib, inp.executor.pyspark_memory_mib,
    )

    executors_per_node, wasted_cpu, wasted_mem = calculate_packing(
        alloc_cpu_mc, alloc_mem, inp.executor.cores, pod_mem,
    )

    warnings = generate_warnings(inp, overhead, executors_per_node, wasted_cpu, wasted_mem)
    recommendation = suggest_better_packing(inp)
    explanation = build_explanation(inp, overhead, pod_mem, executors_per_node, wasted_cpu, wasted_mem)

    nodes_needed = None
    nodes_at_peak = None
    if inp.allocation_mode == "static" and inp.executor_count is not None:
        nodes_needed = calculate_nodes_needed(inp.executor_count, executors_per_node)
    elif inp.allocation_mode == "dynamic" and inp.dynamic_config is not None:
        nodes_at_peak = calculate_nodes_needed(inp.dynamic_config.max_executors, executors_per_node)

    config_snippet = generate_config_snippet(inp, overhead, pod_mem)
    yaml_snippet = generate_yaml_snippet(inp, overhead, pod_mem)

    return PackingResult(
        overhead_mib=overhead,
        pod_memory_mib=pod_mem,
        executors_per_node=executors_per_node,
        wasted_cpu=wasted_cpu,
        wasted_memory_mib=wasted_mem,
        warnings=warnings,
        config_snippet=config_snippet,
        yaml_snippet=yaml_snippet,
        recommendation=recommendation,
        nodes_needed=nodes_needed,
        nodes_at_peak=nodes_at_peak,
        explanation=explanation,
    )
