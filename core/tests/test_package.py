"""Verify the package metadata and imports work from an installed distribution."""

import importlib.metadata
import subprocess
import sys


def test_version_matches_metadata():
    import tuyere
    meta_version = importlib.metadata.version("tuyere")
    assert tuyere.__version__ == meta_version


def test_console_script_entry_point():
    eps = importlib.metadata.entry_points()
    if hasattr(eps, "select"):
        scripts = list(eps.select(group="console_scripts", name="tuyere"))
    else:
        scripts = [ep for ep in eps.get("console_scripts", []) if ep.name == "tuyere"]
    assert len(scripts) == 1
    assert scripts[0].value == "tuyere.cli:main"


def test_cli_help_runs():
    result = subprocess.run(
        [sys.executable, "-m", "tuyere", "--help"],
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0
    output = (result.stdout + result.stderr).lower()
    assert "tuyere" in output


def test_public_api_imports():
    from tuyere import (
        calculate,
        calculate_cost,
        CalculatorInput,
        CostInput,
        ExecutorConfig,
        NodeSpec,
        SparkVersion,
    )
    assert callable(calculate)
    assert callable(calculate_cost)


def test_presets_load():
    from tuyere.presets import PRESETS
    assert len(PRESETS) > 0
    preset = next(iter(PRESETS.values()))
    assert preset.vcpu > 0
    assert preset.memory_mib > 0
