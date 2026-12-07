from spark_k8s_toolkit.formatter import generate_config_snippet, generate_yaml_snippet
from spark_k8s_toolkit.types import (
    CalculatorInput,
    DynamicAllocationConfig,
    ExecutorConfig,
    NodeSpec,
    SparkVersion,
)


class TestConfigSnippet:
    def test_static_basic(self):
        inp = CalculatorInput(
            node=NodeSpec(vcpu=4, memory_mib=16384),
            executor=ExecutorConfig(cores=2, memory_mib=4096),
            executor_count=10,
        )
        snippet = generate_config_snippet(inp, 410, 4506)
        assert "spark.executor.cores" in snippet
        assert "spark.executor.memory" in snippet
        assert "spark.executor.instances" in snippet
        assert "10" in snippet

    def test_dynamic_includes_shuffle_tracking(self):
        inp = CalculatorInput(
            node=NodeSpec(vcpu=4, memory_mib=16384),
            executor=ExecutorConfig(cores=2, memory_mib=4096),
            allocation_mode="dynamic",
            dynamic_config=DynamicAllocationConfig(min_executors=1, initial_executors=2, max_executors=10),
        )
        snippet = generate_config_snippet(inp, 410, 4506)
        assert "dynamicAllocation.enabled" in snippet
        assert "shuffleTracking" in snippet

    def test_explicit_overhead(self):
        inp = CalculatorInput(
            node=NodeSpec(vcpu=4, memory_mib=16384),
            executor=ExecutorConfig(cores=2, memory_mib=4096, memory_overhead_mib=512),
        )
        snippet = generate_config_snippet(inp, 512, 4608)
        assert "memoryOverhead" in snippet
        assert "512m" in snippet

    def test_v2_4_no_shuffle_tracking_in_dynamic(self):
        inp = CalculatorInput(
            node=NodeSpec(vcpu=4, memory_mib=16384),
            executor=ExecutorConfig(cores=2, memory_mib=4096),
            spark_version=SparkVersion.V2_4,
            allocation_mode="dynamic",
            dynamic_config=DynamicAllocationConfig(min_executors=1, initial_executors=2, max_executors=5),
        )
        snippet = generate_config_snippet(inp, 410, 4506)
        assert "shuffleTracking" not in snippet


class TestYamlSnippet:
    def test_valid_yaml_structure(self):
        inp = CalculatorInput(
            node=NodeSpec(vcpu=4, memory_mib=16384),
            executor=ExecutorConfig(cores=2, memory_mib=4096),
            executor_count=5,
        )
        snippet = generate_yaml_snippet(inp, 410, 4506)
        assert "apiVersion:" in snippet
        assert "SparkApplication" in snippet
        assert "sparkConf:" in snippet
        assert "executor:" in snippet

    def test_includes_overhead(self):
        inp = CalculatorInput(
            node=NodeSpec(vcpu=4, memory_mib=16384),
            executor=ExecutorConfig(cores=2, memory_mib=4096),
            executor_count=5,
        )
        snippet = generate_yaml_snippet(inp, 410, 4506)
        assert "410m" in snippet
