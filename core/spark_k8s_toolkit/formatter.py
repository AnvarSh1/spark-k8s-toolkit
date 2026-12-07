from __future__ import annotations

from spark_k8s_toolkit.types import CalculatorInput
from spark_k8s_toolkit.versions import get_version_info


def generate_config_snippet(inp: CalculatorInput, overhead_mib: int, pod_memory_mib: int) -> str:
    info = get_version_info(inp.spark_version)
    lines: list[str] = []

    lines.append(f"spark.executor.cores              {inp.executor.cores}")
    lines.append(f"spark.executor.memory             {inp.executor.memory_mib}m")

    if inp.executor.memory_overhead_mib is not None:
        lines.append(f"spark.executor.memoryOverhead      {inp.executor.memory_overhead_mib}m")
    elif inp.executor.overhead_factor is not None:
        if info.has_per_role_overhead_factor:
            lines.append(f"{info.per_role_overhead_factor_property}  {inp.executor.overhead_factor}")
        else:
            lines.append(f"{info.overhead_factor_property}  {inp.executor.overhead_factor}")

    if inp.executor.off_heap_mib > 0:
        lines.append(f"spark.memory.offHeap.enabled       true")
        lines.append(f"spark.memory.offHeap.size          {inp.executor.off_heap_mib}m")

    if inp.executor.pyspark_memory_mib > 0:
        lines.append(f"spark.executor.pyspark.memory      {inp.executor.pyspark_memory_mib}m")

    if inp.allocation_mode == "static" and inp.executor_count is not None:
        lines.append(f"spark.executor.instances           {inp.executor_count}")
    elif inp.allocation_mode == "dynamic" and inp.dynamic_config is not None:
        lines.append(f"spark.dynamicAllocation.enabled    true")
        lines.append(f"spark.dynamicAllocation.minExecutors  {inp.dynamic_config.min_executors}")
        lines.append(f"spark.dynamicAllocation.initialExecutors  {inp.dynamic_config.initial_executors}")
        lines.append(f"spark.dynamicAllocation.maxExecutors  {inp.dynamic_config.max_executors}")
        if info.has_dynamic_allocation_on_k8s and info.shuffle_tracking_property:
            lines.append(f"{info.shuffle_tracking_property}  true")

    return "\n".join(lines)


def generate_yaml_snippet(inp: CalculatorInput, overhead_mib: int, pod_memory_mib: int) -> str:
    info = get_version_info(inp.spark_version)

    spark_conf_lines: list[str] = []
    spark_conf_lines.append(f'    spark.executor.cores: "{inp.executor.cores}"')
    spark_conf_lines.append(f'    spark.executor.memory: "{inp.executor.memory_mib}m"')

    if inp.executor.memory_overhead_mib is not None:
        spark_conf_lines.append(f'    spark.executor.memoryOverhead: "{inp.executor.memory_overhead_mib}m"')
    elif inp.executor.overhead_factor is not None:
        prop = info.per_role_overhead_factor_property if info.has_per_role_overhead_factor else info.overhead_factor_property
        spark_conf_lines.append(f'    {prop}: "{inp.executor.overhead_factor}"')

    if inp.executor.off_heap_mib > 0:
        spark_conf_lines.append(f'    spark.memory.offHeap.enabled: "true"')
        spark_conf_lines.append(f'    spark.memory.offHeap.size: "{inp.executor.off_heap_mib}m"')

    if inp.executor.pyspark_memory_mib > 0:
        spark_conf_lines.append(f'    spark.executor.pyspark.memory: "{inp.executor.pyspark_memory_mib}m"')

    if inp.allocation_mode == "static" and inp.executor_count is not None:
        spark_conf_lines.append(f'    spark.executor.instances: "{inp.executor_count}"')
    elif inp.allocation_mode == "dynamic" and inp.dynamic_config is not None:
        spark_conf_lines.append(f'    spark.dynamicAllocation.enabled: "true"')
        spark_conf_lines.append(f'    spark.dynamicAllocation.minExecutors: "{inp.dynamic_config.min_executors}"')
        spark_conf_lines.append(f'    spark.dynamicAllocation.initialExecutors: "{inp.dynamic_config.initial_executors}"')
        spark_conf_lines.append(f'    spark.dynamicAllocation.maxExecutors: "{inp.dynamic_config.max_executors}"')
        if info.has_dynamic_allocation_on_k8s and info.shuffle_tracking_property:
            spark_conf_lines.append(f'    {info.shuffle_tracking_property}: "true"')

    spark_conf = "\n".join(spark_conf_lines)

    return f"""apiVersion: sparkoperator.k8s.io/v1beta2
kind: SparkApplication
metadata:
  name: my-spark-app
spec:
  type: Scala
  mode: cluster
  sparkConf:
{spark_conf}
  executor:
    cores: {inp.executor.cores}
    memory: "{inp.executor.memory_mib}m"
    memoryOverhead: "{overhead_mib}m"
    instances: {inp.executor_count or (inp.dynamic_config.initial_executors if inp.dynamic_config else 1)}"""
