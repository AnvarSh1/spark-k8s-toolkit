import math

import pytest

from spark_k8s_toolkit.calculator import (
    calculate,
    calculate_cost,
    calculate_nodes_needed,
    calculate_overhead,
    calculate_packing,
    calculate_pod_memory,
)
from spark_k8s_toolkit.types import (
    CalculatorInput,
    CostInput,
    DynamicAllocationConfig,
    ExecutorConfig,
    NodeSpec,
    SparkVersion,
)


class TestCalculateOverhead:
    def test_jvm_default_factor(self):
        result = calculate_overhead(4096, "jvm", SparkVersion.V3_X)
        assert result == math.ceil(0.1 * 4096)

    def test_pyspark_default_factor(self):
        result = calculate_overhead(4096, "pyspark", SparkVersion.V3_X)
        assert result == math.ceil(0.4 * 4096)

    def test_r_default_factor(self):
        result = calculate_overhead(4096, "r", SparkVersion.V3_X)
        assert result == math.ceil(0.4 * 4096)

    def test_min_384_mib_floor(self):
        result = calculate_overhead(1024, "jvm", SparkVersion.V3_X)
        assert result == 384

    def test_explicit_override(self):
        result = calculate_overhead(4096, "jvm", SparkVersion.V3_X, explicit_overhead_mib=512)
        assert result == 512

    def test_custom_factor(self):
        result = calculate_overhead(4096, "jvm", SparkVersion.V3_X, overhead_factor=0.2)
        assert result == math.ceil(0.2 * 4096)

    def test_small_memory_hits_floor(self):
        result = calculate_overhead(100, "jvm", SparkVersion.V3_X)
        assert result == 384

    def test_v2_4_same_defaults(self):
        result = calculate_overhead(4096, "pyspark", SparkVersion.V2_4)
        assert result == math.ceil(0.4 * 4096)


class TestCalculatePodMemory:
    def test_basic(self):
        assert calculate_pod_memory(4096, 410) == 4506

    def test_with_off_heap(self):
        assert calculate_pod_memory(4096, 410, off_heap_mib=512) == 5018

    def test_with_pyspark_memory(self):
        assert calculate_pod_memory(4096, 1639, pyspark_memory_mib=256) == 5991

    def test_all_components(self):
        assert calculate_pod_memory(4096, 410, off_heap_mib=512, pyspark_memory_mib=256) == 5274


class TestCalculatePacking:
    def test_exact_fit(self):
        execs, w_cpu, w_mem = calculate_packing(4000, 8192, 2, 4096)
        assert execs == 2
        assert w_cpu == 0.0
        assert w_mem == 0

    def test_cpu_limited(self):
        execs, w_cpu, w_mem = calculate_packing(4000, 32768, 2, 4096)
        assert execs == 2
        assert w_cpu == 0.0
        assert w_mem == 32768 - 2 * 4096

    def test_memory_limited(self):
        execs, w_cpu, w_mem = calculate_packing(16000, 8192, 2, 4096)
        assert execs == 2
        assert w_cpu == 12.0
        assert w_mem == 0

    def test_no_fit(self):
        execs, w_cpu, w_mem = calculate_packing(1000, 2048, 2, 4096)
        assert execs == 0

    def test_remainder(self):
        execs, w_cpu, w_mem = calculate_packing(7000, 15000, 2, 4500)
        assert execs == 3
        assert w_cpu == pytest.approx(1.0)
        assert w_mem == 15000 - 3 * 4500

    def test_zero_cores(self):
        execs, w_cpu, w_mem = calculate_packing(4000, 8192, 0, 4096)
        assert execs == 0


class TestCalculateNodesNeeded:
    def test_exact_division(self):
        assert calculate_nodes_needed(10, 5) == 2

    def test_remainder(self):
        assert calculate_nodes_needed(11, 5) == 3

    def test_single_executor(self):
        assert calculate_nodes_needed(1, 5) == 1

    def test_zero_executors_per_node(self):
        assert calculate_nodes_needed(5, 0) == 0


class TestCalculateIntegration:
    def test_m5_xlarge_jvm_basic(self):
        inp = CalculatorInput(
            node=NodeSpec(vcpu=4, memory_mib=16384, allocatable_cpu=3.92, allocatable_memory_mib=15164),
            executor=ExecutorConfig(cores=2, memory_mib=4096),
            spark_version=SparkVersion.V3_X,
            job_type="jvm",
            allocation_mode="static",
            executor_count=10,
        )
        result = calculate(inp)
        assert result.overhead_mib == math.ceil(0.1 * 4096)
        assert result.pod_memory_mib == 4096 + result.overhead_mib
        assert result.executors_per_node > 0
        assert result.nodes_needed is not None
        assert result.nodes_needed > 0
        assert result.config_snippet != ""
        assert result.yaml_snippet != ""

    def test_pyspark_overhead_warning(self):
        inp = CalculatorInput(
            node=NodeSpec(vcpu=4, memory_mib=16384, allocatable_cpu=3.92, allocatable_memory_mib=15164),
            executor=ExecutorConfig(cores=2, memory_mib=4096, overhead_factor=0.1),
            spark_version=SparkVersion.V3_X,
            job_type="pyspark",
        )
        result = calculate(inp)
        severity_messages = [(w.severity, w.message) for w in result.warnings]
        assert any("0.4" in msg and sev == "error" for sev, msg in severity_messages)

    def test_dynamic_allocation_shuffle_warning(self):
        inp = CalculatorInput(
            node=NodeSpec(vcpu=4, memory_mib=16384, allocatable_cpu=3.92, allocatable_memory_mib=15164),
            executor=ExecutorConfig(cores=2, memory_mib=4096),
            spark_version=SparkVersion.V3_X,
            job_type="jvm",
            allocation_mode="dynamic",
            dynamic_config=DynamicAllocationConfig(min_executors=1, initial_executors=2, max_executors=10),
        )
        result = calculate(inp)
        assert any("shuffle tracking" in w.message.lower() for w in result.warnings)
        assert result.nodes_at_peak is not None

    def test_v2_4_dynamic_allocation_error(self):
        inp = CalculatorInput(
            node=NodeSpec(vcpu=4, memory_mib=16384, allocatable_cpu=3.92, allocatable_memory_mib=15164),
            executor=ExecutorConfig(cores=2, memory_mib=4096),
            spark_version=SparkVersion.V2_4,
            job_type="jvm",
            allocation_mode="dynamic",
            dynamic_config=DynamicAllocationConfig(min_executors=1, initial_executors=2, max_executors=10),
        )
        result = calculate(inp)
        assert any("not supported" in w.message.lower() and w.severity == "error" for w in result.warnings)

    def test_v2_4_deprecation_warning(self):
        inp = CalculatorInput(
            node=NodeSpec(vcpu=4, memory_mib=16384),
            executor=ExecutorConfig(cores=2, memory_mib=4096),
            spark_version=SparkVersion.V2_4,
        )
        result = calculate(inp)
        assert any("deprecated" in w.message.lower() for w in result.warnings)

    def test_no_executors_fit_warning(self):
        inp = CalculatorInput(
            node=NodeSpec(vcpu=1, memory_mib=512, allocatable_cpu=0.9, allocatable_memory_mib=400),
            executor=ExecutorConfig(cores=2, memory_mib=4096),
        )
        result = calculate(inp)
        assert result.executors_per_node == 0
        assert any("no executors fit" in w.message.lower() for w in result.warnings)

    def test_recommendation_exists_for_wasteful_config(self):
        inp = CalculatorInput(
            node=NodeSpec(vcpu=8, memory_mib=32768, allocatable_cpu=7.92, allocatable_memory_mib=31484),
            executor=ExecutorConfig(cores=3, memory_mib=4096),
            spark_version=SparkVersion.V3_X,
            job_type="jvm",
        )
        result = calculate(inp)
        assert result.recommendation is not None or result.wasted_cpu < 1.0

    def test_explanation_keys(self):
        inp = CalculatorInput(
            node=NodeSpec(vcpu=4, memory_mib=16384, allocatable_cpu=3.92, allocatable_memory_mib=15164),
            executor=ExecutorConfig(cores=2, memory_mib=4096),
        )
        result = calculate(inp)
        assert "overhead" in result.explanation
        assert "pod_memory" in result.explanation
        assert "packing" in result.explanation
        assert "waste" in result.explanation


class TestCalculateCost:
    def _make_result(self, executors_per_node=3, nodes_needed=4, recommendation=None):
        from spark_k8s_toolkit.types import PackingResult
        return PackingResult(
            overhead_mib=819,
            pod_memory_mib=9011,
            executors_per_node=executors_per_node,
            wasted_cpu=0.92,
            wasted_memory_mib=1451,
            nodes_needed=nodes_needed,
            recommendation=recommendation,
        )

    def test_basic_cost(self):
        result = self._make_result()
        cost_input = CostInput(node_price_per_hour=0.384, runtime_hours=2.0)
        cost = calculate_cost(result, cost_input, node_count=4)
        assert cost.cost_per_executor_hour == pytest.approx(0.384 / 3)
        assert cost.total_node_hours == pytest.approx(8.0)
        assert cost.total_cost == pytest.approx(8.0 * 0.384)
        assert cost.spot_cost is None
        assert cost.spot_savings_pct is None

    def test_with_spot(self):
        result = self._make_result()
        cost_input = CostInput(node_price_per_hour=0.384, spot_price_per_hour=0.12, runtime_hours=1.0)
        cost = calculate_cost(result, cost_input, node_count=4)
        assert cost.spot_cost == pytest.approx(4 * 0.12)
        assert cost.spot_savings_pct == pytest.approx((0.384 - 0.12) / 0.384 * 100)

    def test_with_recommendation(self):
        from spark_k8s_toolkit.types import Recommendation
        rec = Recommendation(
            executor_cores=2, executor_memory_mib=4096,
            executors_per_node=7, wasted_cpu=0.1, wasted_memory_mib=100,
            explanation="test",
        )
        result = self._make_result(executors_per_node=3, nodes_needed=4, recommendation=rec)
        cost_input = CostInput(node_price_per_hour=0.384, runtime_hours=1.0)
        cost = calculate_cost(result, cost_input, node_count=4)
        assert cost.recommended_total_cost is not None
        assert cost.recommended_total_cost < cost.total_cost

    def test_zero_executors(self):
        result = self._make_result(executors_per_node=0)
        cost_input = CostInput(node_price_per_hour=0.384, runtime_hours=1.0)
        cost = calculate_cost(result, cost_input, node_count=0)
        assert cost.total_cost == 0
        assert cost.cost_per_executor_hour == 0
