from __future__ import annotations

import argparse
import json
import sys

from tuyere import calculate, calculate_cost
from tuyere.linter import detect_job_type_from_config, lint_config, parse_spark_config
from tuyere.presets import PRESETS, get_preset
from tuyere.types import (
    CalculatorInput,
    CostInput,
    DynamicAllocationConfig,
    ExecutorConfig,
    NodeSpec,
    SparkVersion,
)


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="tuyere",
        description="Tuyere — sizing and tuning for Apache Spark on Kubernetes",
    )

    node = p.add_argument_group("node")
    node.add_argument("--preset", choices=list(PRESETS.keys()), help="Instance type preset (estimates)")
    node.add_argument("--vcpu", type=float, help="Node vCPU count")
    node.add_argument("--memory", type=int, help="Node memory in MiB")
    node.add_argument("--allocatable-cpu", type=float, help="Allocatable CPU (overrides vcpu)")
    node.add_argument("--allocatable-memory", type=int, help="Allocatable memory in MiB (overrides memory)")

    exe = p.add_argument_group("executor")
    exe.add_argument("--cores", type=int, help="Executor cores")
    exe.add_argument("--executor-memory", type=int, help="Executor memory in MiB")
    exe.add_argument("--overhead", type=int, help="Explicit memory overhead in MiB")
    exe.add_argument("--overhead-factor", type=float, help="Memory overhead factor")
    exe.add_argument("--off-heap", type=int, default=0, help="Off-heap memory in MiB")
    exe.add_argument("--pyspark-memory", type=int, default=0, help="PySpark memory in MiB")

    switches = p.add_argument_group("switches")
    switches.add_argument("--spark-version", choices=["2.4", "3.x", "4.x"], default="3.x", help="Linter rule set to apply (default: 3.x)")
    switches.add_argument("--job-type", choices=["jvm", "pyspark", "r"], default="jvm")
    switches.add_argument("--allocation", choices=["static", "dynamic"], default="static")

    static = p.add_argument_group("static allocation")
    static.add_argument("--executors", type=int, help="Number of executors (static mode)")

    dynamic = p.add_argument_group("dynamic allocation")
    dynamic.add_argument("--min-executors", type=int, help="Min executors")
    dynamic.add_argument("--initial-executors", type=int, help="Initial executors")
    dynamic.add_argument("--max-executors", type=int, help="Max executors")

    cost = p.add_argument_group("cost estimation")
    cost.add_argument("--node-price", type=float, help="On-demand price per node-hour ($)")
    cost.add_argument("--spot-price", type=float, help="Spot price per node-hour ($)")
    cost.add_argument("--runtime-hours", type=float, default=1.0, help="Expected job runtime in hours (default: 1)")

    p.add_argument("--json", dest="json_output", action="store_true", help="Output as JSON")
    p.add_argument("--list-presets", action="store_true", help="List available instance presets")
    p.add_argument("--lint", nargs="?", const="-", metavar="FILE", help="Lint a Spark config file (or stdin if no file given)")

    return p


def print_table(result, inp: CalculatorInput) -> None:
    print("=" * 60)
    print("  Spark-on-K8s Pod Packing Calculator")
    print("=" * 60)
    print()
    print(f"  Spark Version:     {inp.spark_version.value}")
    print(f"  Job Type:          {inp.job_type}")
    print(f"  Allocation Mode:   {inp.allocation_mode}")
    print()
    print("── Results ──────────────────────────────────────")
    print(f"  Memory Overhead:       {result.overhead_mib} MiB")
    print(f"  Pod Memory Request:    {result.pod_memory_mib} MiB")
    print(f"  Executors per Node:    {result.executors_per_node}")
    print(f"  Wasted CPU per Node:   {result.wasted_cpu:.2f} vCPU")
    print(f"  Wasted Memory per Node:{result.wasted_memory_mib} MiB")

    if result.nodes_needed is not None:
        print(f"  Nodes Needed:          {result.nodes_needed}")
    if result.nodes_at_peak is not None:
        print(f"  Nodes at Peak:         {result.nodes_at_peak}")

    print()
    for key, text in result.explanation.items():
        print(f"  {text}")

    if result.warnings:
        print()
        print("── Warnings ─────────────────────────────────────")
        for w in result.warnings:
            icon = {"info": "ℹ", "warning": "⚠", "error": "✖"}[w.severity]
            print(f"  {icon} [{w.severity.upper()}] {w.message}")
            if w.docs_url:
                print(f"    Docs: {w.docs_url}")
            if w.property_name:
                print(f"    Property: {w.property_name}")

    if result.recommendation:
        print()
        print("── Recommendation ───────────────────────────────")
        print(f"  {result.recommendation.explanation}")

    if result.cost:
        c = result.cost
        print()
        print("── Cost Breakdown ───────────────────────────────")
        print(f"  Total Cost (On-Demand): ${c.total_cost:.2f}")
        print(f"  Cost per Executor-Hour: ${c.cost_per_executor_hour:.4f}")
        print(f"  Total Node-Hours:       {c.total_node_hours:.1f}")
        if c.spot_cost is not None and c.spot_savings_pct is not None:
            print(f"  Spot Cost:              ${c.spot_cost:.2f} ({c.spot_savings_pct:.1f}% savings)")
        if c.recommended_total_cost is not None and c.recommended_savings_pct is not None:
            print(f"  Cost w/ Recommendation: ${c.recommended_total_cost:.2f} ({c.recommended_savings_pct:.1f}% savings)")

    print()
    print("── Spark Config ─────────────────────────────────")
    print(result.config_snippet)
    print()
    print("── SparkApplication YAML ────────────────────────")
    print(result.yaml_snippet)
    print()


def print_json(result) -> None:
    data = {
        "overhead_mib": result.overhead_mib,
        "pod_memory_mib": result.pod_memory_mib,
        "executors_per_node": result.executors_per_node,
        "wasted_cpu": result.wasted_cpu,
        "wasted_memory_mib": result.wasted_memory_mib,
        "nodes_needed": result.nodes_needed,
        "nodes_at_peak": result.nodes_at_peak,
        "warnings": [
            {"message": w.message, "severity": w.severity, "docs_url": w.docs_url, "property_name": w.property_name}
            for w in result.warnings
        ],
        "recommendation": {
            "executor_cores": result.recommendation.executor_cores,
            "executor_memory_mib": result.recommendation.executor_memory_mib,
            "executors_per_node": result.recommendation.executors_per_node,
            "explanation": result.recommendation.explanation,
        } if result.recommendation else None,
        "explanation": result.explanation,
        "config_snippet": result.config_snippet,
        "yaml_snippet": result.yaml_snippet,
        "cost": {
            "total_cost": result.cost.total_cost,
            "cost_per_executor_hour": result.cost.cost_per_executor_hour,
            "total_node_hours": result.cost.total_node_hours,
            "spot_cost": result.cost.spot_cost,
            "spot_savings_pct": result.cost.spot_savings_pct,
            "recommended_total_cost": result.cost.recommended_total_cost,
            "recommended_savings_pct": result.cost.recommended_savings_pct,
        } if result.cost else None,
    }
    print(json.dumps(data, indent=2))


def main() -> None:
    parser = build_parser()
    args = parser.parse_args()

    if args.list_presets:
        print(f"{'Name':<20} {'Provider':<8} {'vCPU':>5} {'Memory':>8} {'Alloc CPU':>10} {'Alloc Mem':>10}  Category")
        print("-" * 90)
        for p in PRESETS.values():
            print(f"{p.name:<20} {p.provider:<8} {p.vcpu:>5} {p.memory_mib:>7}M {p.allocatable_cpu_millicores/1000:>9.2f} {p.allocatable_memory_mib:>9}M  {p.category}")
        return

    if args.lint is not None:
        if args.lint == "-":
            text = sys.stdin.read()
        else:
            with open(args.lint) as f:
                text = f.read()
        config = parse_spark_config(text)
        if not config:
            print("No spark.* properties found.")
            return
        detected_type = detect_job_type_from_config(text)
        lint_job_type = detected_type or args.job_type
        findings = lint_config(config, spark_version=args.spark_version, job_type=lint_job_type)
        if not findings:
            print("No issues found — config looks good.")
            return
        if args.json_output:
            print(json.dumps([{
                "rule": f.rule, "severity": f.severity,
                "message": f.message, "property": f.property_name,
                "rule_url": f"https://docs.tuyerelab.dev/rules/{f.rule}",
            } for f in findings], indent=2))
        else:
            icons = {"error": "✖", "warning": "⚠", "info": "ℹ"}
            for f in findings:
                print(f"  {icons[f.severity]} [{f.severity.upper()}] {f.message}")
                if f.property_name:
                    print(f"    Property: {f.property_name}")
                print(f"    Rule: https://docs.tuyerelab.dev/rules/{f.rule}")
        return

    if not args.cores or not args.executor_memory:
        parser.error("--cores and --executor-memory are required")
        return

    if args.preset:
        preset = get_preset(args.preset)
        node = NodeSpec(
            vcpu=preset.vcpu,
            memory_mib=preset.memory_mib,
            allocatable_cpu=preset.allocatable_cpu_millicores / 1000,
            allocatable_memory_mib=preset.allocatable_memory_mib,
        )
    elif args.vcpu and args.memory:
        node = NodeSpec(
            vcpu=args.vcpu,
            memory_mib=args.memory,
            allocatable_cpu=args.allocatable_cpu,
            allocatable_memory_mib=args.allocatable_memory,
        )
    else:
        parser.error("Either --preset or both --vcpu and --memory are required")
        return

    version_map = {"2.4": SparkVersion.V2_4, "3.x": SparkVersion.V3_X, "4.x": SparkVersion.V4_X}

    executor = ExecutorConfig(
        cores=args.cores,
        memory_mib=args.executor_memory,
        memory_overhead_mib=args.overhead,
        overhead_factor=args.overhead_factor,
        off_heap_mib=args.off_heap,
        pyspark_memory_mib=args.pyspark_memory,
    )

    dynamic_config = None
    if args.allocation == "dynamic":
        if not all([args.min_executors is not None, args.initial_executors is not None, args.max_executors is not None]):
            parser.error("Dynamic allocation requires --min-executors, --initial-executors, and --max-executors")
            return
        dynamic_config = DynamicAllocationConfig(
            min_executors=args.min_executors,
            initial_executors=args.initial_executors,
            max_executors=args.max_executors,
        )

    inp = CalculatorInput(
        node=node,
        executor=executor,
        spark_version=version_map[args.spark_version],
        job_type=args.job_type,
        allocation_mode=args.allocation,
        executor_count=args.executors,
        dynamic_config=dynamic_config,
    )

    result = calculate(inp)

    if args.node_price is not None:
        cost_input = CostInput(
            node_price_per_hour=args.node_price,
            spot_price_per_hour=args.spot_price,
            runtime_hours=args.runtime_hours,
        )
        node_count = result.nodes_needed or result.nodes_at_peak or 1
        result.cost = calculate_cost(result, cost_input, node_count)

    if args.json_output:
        print_json(result)
    else:
        print_table(result, inp)
