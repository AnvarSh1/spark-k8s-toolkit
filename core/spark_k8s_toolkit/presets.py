"""
EC2 instance presets with estimated Kubernetes allocatable resources.

Allocatable = capacity minus kubelet reserved, system reserved, and eviction threshold.
These are estimates based on EKS defaults. Actual values depend on AMI, kubelet config,
and DaemonSet overhead. Use `kubectl describe node` for real numbers.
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


PRESETS: dict[str, InstancePreset] = {
    "m5.xlarge": InstancePreset(
        name="m5.xlarge",
        vcpu=4,
        memory_mib=16384,
        allocatable_cpu_millicores=3920,
        allocatable_memory_mib=15164,
        category="General Purpose",
    ),
    "m5.2xlarge": InstancePreset(
        name="m5.2xlarge",
        vcpu=8,
        memory_mib=32768,
        allocatable_cpu_millicores=7920,
        allocatable_memory_mib=31484,
        category="General Purpose",
    ),
    "m5.4xlarge": InstancePreset(
        name="m5.4xlarge",
        vcpu=16,
        memory_mib=65536,
        allocatable_cpu_millicores=15920,
        allocatable_memory_mib=64220,
        category="General Purpose",
    ),
    "m5.8xlarge": InstancePreset(
        name="m5.8xlarge",
        vcpu=32,
        memory_mib=131072,
        allocatable_cpu_millicores=31920,
        allocatable_memory_mib=128860,
        category="General Purpose",
    ),
    "r5.xlarge": InstancePreset(
        name="r5.xlarge",
        vcpu=4,
        memory_mib=32768,
        allocatable_cpu_millicores=3920,
        allocatable_memory_mib=31484,
        category="Memory Optimized",
    ),
    "r5.2xlarge": InstancePreset(
        name="r5.2xlarge",
        vcpu=8,
        memory_mib=65536,
        allocatable_cpu_millicores=7920,
        allocatable_memory_mib=64220,
        category="Memory Optimized",
    ),
    "r5.4xlarge": InstancePreset(
        name="r5.4xlarge",
        vcpu=16,
        memory_mib=131072,
        allocatable_cpu_millicores=15920,
        allocatable_memory_mib=128860,
        category="Memory Optimized",
    ),
    "c5.xlarge": InstancePreset(
        name="c5.xlarge",
        vcpu=4,
        memory_mib=8192,
        allocatable_cpu_millicores=3920,
        allocatable_memory_mib=7404,
        category="Compute Optimized",
    ),
    "c5.2xlarge": InstancePreset(
        name="c5.2xlarge",
        vcpu=8,
        memory_mib=16384,
        allocatable_cpu_millicores=7920,
        allocatable_memory_mib=15164,
        category="Compute Optimized",
    ),
    "c5.4xlarge": InstancePreset(
        name="c5.4xlarge",
        vcpu=16,
        memory_mib=32768,
        allocatable_cpu_millicores=15920,
        allocatable_memory_mib=31484,
        category="Compute Optimized",
    ),
}


def get_preset(name: str) -> InstancePreset | None:
    return PRESETS.get(name)


def list_presets() -> list[InstancePreset]:
    return list(PRESETS.values())
