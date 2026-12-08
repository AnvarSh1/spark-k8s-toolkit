"""
Instance presets with estimated Kubernetes allocatable resources.

Allocatable = capacity minus kubelet/system reserved and eviction threshold.
These are estimates based on managed K8s defaults (EKS, AKS, GKE).
Actual values depend on OS image, kubelet config, and DaemonSet overhead.
Use `kubectl describe node` for real numbers.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class InstancePreset:
    name: str
    vcpu: int
    memory_mib: int
    allocatable_cpu_millicores: int
    allocatable_memory_mib: int
    category: str
    provider: str


PRESETS: dict[str, InstancePreset] = {
    # --- AWS (EKS) ---
    "m5.xlarge": InstancePreset(
        name="m5.xlarge", vcpu=4, memory_mib=16384,
        allocatable_cpu_millicores=3920, allocatable_memory_mib=15164,
        category="General Purpose", provider="aws",
    ),
    "m5.2xlarge": InstancePreset(
        name="m5.2xlarge", vcpu=8, memory_mib=32768,
        allocatable_cpu_millicores=7920, allocatable_memory_mib=31484,
        category="General Purpose", provider="aws",
    ),
    "m5.4xlarge": InstancePreset(
        name="m5.4xlarge", vcpu=16, memory_mib=65536,
        allocatable_cpu_millicores=15920, allocatable_memory_mib=64220,
        category="General Purpose", provider="aws",
    ),
    "m5.8xlarge": InstancePreset(
        name="m5.8xlarge", vcpu=32, memory_mib=131072,
        allocatable_cpu_millicores=31920, allocatable_memory_mib=128860,
        category="General Purpose", provider="aws",
    ),
    "r5.xlarge": InstancePreset(
        name="r5.xlarge", vcpu=4, memory_mib=32768,
        allocatable_cpu_millicores=3920, allocatable_memory_mib=31484,
        category="Memory Optimized", provider="aws",
    ),
    "r5.2xlarge": InstancePreset(
        name="r5.2xlarge", vcpu=8, memory_mib=65536,
        allocatable_cpu_millicores=7920, allocatable_memory_mib=64220,
        category="Memory Optimized", provider="aws",
    ),
    "r5.4xlarge": InstancePreset(
        name="r5.4xlarge", vcpu=16, memory_mib=131072,
        allocatable_cpu_millicores=15920, allocatable_memory_mib=128860,
        category="Memory Optimized", provider="aws",
    ),
    "c5.xlarge": InstancePreset(
        name="c5.xlarge", vcpu=4, memory_mib=8192,
        allocatable_cpu_millicores=3920, allocatable_memory_mib=7404,
        category="Compute Optimized", provider="aws",
    ),
    "c5.2xlarge": InstancePreset(
        name="c5.2xlarge", vcpu=8, memory_mib=16384,
        allocatable_cpu_millicores=7920, allocatable_memory_mib=15164,
        category="Compute Optimized", provider="aws",
    ),
    "c5.4xlarge": InstancePreset(
        name="c5.4xlarge", vcpu=16, memory_mib=32768,
        allocatable_cpu_millicores=15920, allocatable_memory_mib=31484,
        category="Compute Optimized", provider="aws",
    ),
    # --- Azure (AKS) ---
    "Standard_D4s_v5": InstancePreset(
        name="Standard_D4s_v5", vcpu=4, memory_mib=16384,
        allocatable_cpu_millicores=3860, allocatable_memory_mib=15634,
        category="General Purpose", provider="azure",
    ),
    "Standard_D8s_v5": InstancePreset(
        name="Standard_D8s_v5", vcpu=8, memory_mib=32768,
        allocatable_cpu_millicores=7820, allocatable_memory_mib=32018,
        category="General Purpose", provider="azure",
    ),
    "Standard_D16s_v5": InstancePreset(
        name="Standard_D16s_v5", vcpu=16, memory_mib=65536,
        allocatable_cpu_millicores=15740, allocatable_memory_mib=64786,
        category="General Purpose", provider="azure",
    ),
    "Standard_E4s_v5": InstancePreset(
        name="Standard_E4s_v5", vcpu=4, memory_mib=32768,
        allocatable_cpu_millicores=3860, allocatable_memory_mib=32018,
        category="Memory Optimized", provider="azure",
    ),
    "Standard_E8s_v5": InstancePreset(
        name="Standard_E8s_v5", vcpu=8, memory_mib=65536,
        allocatable_cpu_millicores=7820, allocatable_memory_mib=64786,
        category="Memory Optimized", provider="azure",
    ),
    "Standard_E16s_v5": InstancePreset(
        name="Standard_E16s_v5", vcpu=16, memory_mib=131072,
        allocatable_cpu_millicores=15740, allocatable_memory_mib=130322,
        category="Memory Optimized", provider="azure",
    ),
    "Standard_F4s_v2": InstancePreset(
        name="Standard_F4s_v2", vcpu=4, memory_mib=8192,
        allocatable_cpu_millicores=3860, allocatable_memory_mib=7442,
        category="Compute Optimized", provider="azure",
    ),
    "Standard_F8s_v2": InstancePreset(
        name="Standard_F8s_v2", vcpu=8, memory_mib=16384,
        allocatable_cpu_millicores=7820, allocatable_memory_mib=15634,
        category="Compute Optimized", provider="azure",
    ),
    "Standard_F16s_v2": InstancePreset(
        name="Standard_F16s_v2", vcpu=16, memory_mib=32768,
        allocatable_cpu_millicores=15740, allocatable_memory_mib=32018,
        category="Compute Optimized", provider="azure",
    ),
    # --- GCP (GKE) ---
    "n2-standard-4": InstancePreset(
        name="n2-standard-4", vcpu=4, memory_mib=16384,
        allocatable_cpu_millicores=3920, allocatable_memory_mib=13367,
        category="General Purpose", provider="gcp",
    ),
    "n2-standard-8": InstancePreset(
        name="n2-standard-8", vcpu=8, memory_mib=32768,
        allocatable_cpu_millicores=7910, allocatable_memory_mib=28768,
        category="General Purpose", provider="gcp",
    ),
    "n2-standard-16": InstancePreset(
        name="n2-standard-16", vcpu=16, memory_mib=65536,
        allocatable_cpu_millicores=15890, allocatable_memory_mib=59569,
        category="General Purpose", provider="gcp",
    ),
    "n2-highmem-4": InstancePreset(
        name="n2-highmem-4", vcpu=4, memory_mib=32768,
        allocatable_cpu_millicores=3920, allocatable_memory_mib=28768,
        category="Memory Optimized", provider="gcp",
    ),
    "n2-highmem-8": InstancePreset(
        name="n2-highmem-8", vcpu=8, memory_mib=65536,
        allocatable_cpu_millicores=7910, allocatable_memory_mib=59569,
        category="Memory Optimized", provider="gcp",
    ),
    "n2-highmem-16": InstancePreset(
        name="n2-highmem-16", vcpu=16, memory_mib=131072,
        allocatable_cpu_millicores=15890, allocatable_memory_mib=121173,
        category="Memory Optimized", provider="gcp",
    ),
    "n2-highcpu-4": InstancePreset(
        name="n2-highcpu-4", vcpu=4, memory_mib=4096,
        allocatable_cpu_millicores=3920, allocatable_memory_mib=2717,
        category="Compute Optimized", provider="gcp",
    ),
    "n2-highcpu-8": InstancePreset(
        name="n2-highcpu-8", vcpu=8, memory_mib=8192,
        allocatable_cpu_millicores=7910, allocatable_memory_mib=5994,
        category="Compute Optimized", provider="gcp",
    ),
    "n2-highcpu-16": InstancePreset(
        name="n2-highcpu-16", vcpu=16, memory_mib=16384,
        allocatable_cpu_millicores=15890, allocatable_memory_mib=13367,
        category="Compute Optimized", provider="gcp",
    ),
}


def get_preset(name: str) -> InstancePreset | None:
    return PRESETS.get(name)


def list_presets() -> list[InstancePreset]:
    return list(PRESETS.values())
