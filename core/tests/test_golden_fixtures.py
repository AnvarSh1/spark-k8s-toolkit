"""Golden fixture tests to ensure Python and TypeScript implementations agree."""
import json
from pathlib import Path

import pytest

from tuyere.calculator import calculate
from tuyere.linter import lint_config
from tuyere.types import (
    CalculatorInput,
    ExecutorConfig,
    NodeSpec,
)

FIXTURES = Path(__file__).parent.parent.parent / "fixtures"


def load_json(path: Path):
    return json.loads(path.read_text())


class TestCalculatorGolden:
    cases = load_json(FIXTURES / "calculator" / "cases.json")

    @pytest.mark.parametrize("case", cases, ids=[c["name"] for c in cases])
    def test_case(self, case):
        inp_data = case["input"]
        node = inp_data["node"]
        executor = inp_data["executor"]

        calc_input = CalculatorInput(
            node=NodeSpec(
                vcpu=node["vcpu"],
                memory_mib=node["memoryMib"],
                allocatable_cpu=node.get("allocatableCpu"),
                allocatable_memory_mib=node.get("allocatableMemoryMib"),
            ),
            executor=ExecutorConfig(
                cores=executor["cores"],
                memory_mib=executor["memoryMib"],
                off_heap_mib=executor.get("offHeapMib", 0),
                pyspark_memory_mib=executor.get("pysparkMemoryMib", 0),
                overhead_factor=executor.get("overheadFactor"),
            ),
            spark_version=inp_data.get("sparkVersion", "3.x"),
            job_type=inp_data.get("jobType", "jvm"),
            allocation_mode=inp_data.get("allocationMode", "static"),
            executor_count=inp_data.get("executorCount"),
        )

        result = calculate(calc_input)
        expected = case["expected"]

        assert result.overhead_mib == expected["overheadMib"]
        assert result.pod_memory_mib == expected["podMemoryMib"]
        assert result.executors_per_node == expected["executorsPerNode"]


class TestLinterGolden:
    cases = load_json(FIXTURES / "linter" / "cases.json")

    @pytest.mark.parametrize("case", cases, ids=[c["name"] for c in cases])
    def test_case(self, case):
        findings = lint_config(
            case["config"],
            spark_version=case.get("sparkVersion", "3.x"),
            job_type=case.get("jobType", "jvm"),
        )

        found_rules = {f.rule for f in findings}
        for expected_rule in case["expectedRules"]:
            assert expected_rule in found_rules, (
                f"Expected rule '{expected_rule}' not found. "
                f"Got: {sorted(found_rules)}"
            )
