from __future__ import annotations

import math
from dataclasses import dataclass, field
from enum import Enum
from typing import Literal


class SparkVersion(str, Enum):
    V2_4 = "2.4"
    V3_X = "3.x"
    V4_X = "4.x"


JobType = Literal["jvm", "pyspark", "r"]
AllocationMode = Literal["static", "dynamic"]


@dataclass
class NodeSpec:
    vcpu: float
    memory_mib: int
    allocatable_cpu: float | None = None
    allocatable_memory_mib: int | None = None

    @property
    def effective_cpu(self) -> float:
        return self.allocatable_cpu if self.allocatable_cpu is not None else self.vcpu

    @property
    def effective_memory_mib(self) -> int:
        return self.allocatable_memory_mib if self.allocatable_memory_mib is not None else self.memory_mib


@dataclass
class ExecutorConfig:
    cores: int
    memory_mib: int
    memory_overhead_mib: int | None = None
    overhead_factor: float | None = None
    off_heap_mib: int = 0
    pyspark_memory_mib: int = 0


@dataclass
class DynamicAllocationConfig:
    min_executors: int
    initial_executors: int
    max_executors: int


@dataclass
class CalculatorInput:
    node: NodeSpec
    executor: ExecutorConfig
    spark_version: SparkVersion = SparkVersion.V3_X
    job_type: JobType = "jvm"
    allocation_mode: AllocationMode = "static"
    executor_count: int | None = None
    dynamic_config: DynamicAllocationConfig | None = None


@dataclass
class Warning:
    message: str
    severity: Literal["info", "warning", "error"]
    docs_url: str = ""
    property_name: str = ""


@dataclass
class Recommendation:
    executor_cores: int
    executor_memory_mib: int
    executors_per_node: int
    wasted_cpu: float
    wasted_memory_mib: int
    explanation: str


@dataclass
class CostInput:
    node_price_per_hour: float
    spot_price_per_hour: float | None = None
    runtime_hours: float = 1.0


@dataclass
class CostResult:
    cost_per_node_hour: float
    cost_per_executor_hour: float
    total_node_hours: float
    total_cost: float
    spot_cost: float | None = None
    spot_savings_pct: float | None = None
    recommended_total_cost: float | None = None
    recommended_savings_pct: float | None = None


@dataclass
class LintFinding:
    rule: str
    severity: Literal["info", "warning", "error"]
    message: str
    property_name: str = ""
    docs_url: str = ""


@dataclass
class PackingResult:
    overhead_mib: int
    pod_memory_mib: int
    executors_per_node: int
    wasted_cpu: float
    wasted_memory_mib: int
    warnings: list[Warning] = field(default_factory=list)
    config_snippet: str = ""
    yaml_snippet: str = ""
    recommendation: Recommendation | None = None
    nodes_needed: int | None = None
    nodes_at_peak: int | None = None
    explanation: dict[str, str] = field(default_factory=dict)
    cost: CostResult | None = None
