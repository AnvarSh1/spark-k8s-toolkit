"""
Single source of truth for Spark version differences.

All version-specific property names, defaults, feature flags, and docs URLs
live here. Adding a version means adding one entry — no scattered if-statements.

Sources:
  4.0: https://spark.apache.org/docs/4.0.0/running-on-kubernetes.html#spark-properties
  3.5: https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties
  2.4: https://archive.apache.org/dist/spark/docs/2.4.0/running-on-kubernetes.html#spark-properties
"""

from __future__ import annotations

from dataclasses import dataclass, field
from spark_k8s_toolkit.types import SparkVersion


@dataclass(frozen=True)
class VersionInfo:
    label: str
    deprecated: bool
    docs_k8s_url: str
    docs_config_url: str
    docs_properties_anchor: str

    # Memory overhead
    overhead_factor_property: str
    default_jvm_overhead_factor: float
    default_non_jvm_overhead_factor: float
    min_overhead_mib: int
    has_per_role_overhead_factor: bool
    per_role_overhead_factor_property: str

    # Dynamic allocation
    has_dynamic_allocation_on_k8s: bool
    shuffle_tracking_property: str
    shuffle_tracking_enabled_by_default: bool

    # Decommissioning
    has_decommissioning: bool
    decommission_script_property: str
    decommission_label_property: str

    # CPU
    executor_request_cores_property: str
    has_driver_request_cores: bool
    driver_request_cores_property: str

    # Feature availability notes shown in UI
    notes: list[str] = field(default_factory=list)


VERSIONS: dict[SparkVersion, VersionInfo] = {
    SparkVersion.V2_4: VersionInfo(
        label="Spark 2.4",
        deprecated=True,
        docs_k8s_url="https://archive.apache.org/dist/spark/docs/2.4.0/running-on-kubernetes.html",
        docs_config_url="https://archive.apache.org/dist/spark/docs/2.4.0/configuration.html",
        docs_properties_anchor="#spark-properties",
        overhead_factor_property="spark.kubernetes.memoryOverheadFactor",
        default_jvm_overhead_factor=0.1,
        default_non_jvm_overhead_factor=0.4,
        min_overhead_mib=384,
        has_per_role_overhead_factor=False,
        per_role_overhead_factor_property="",
        has_dynamic_allocation_on_k8s=False,
        shuffle_tracking_property="",
        shuffle_tracking_enabled_by_default=False,
        has_decommissioning=False,
        decommission_script_property="",
        decommission_label_property="",
        executor_request_cores_property="spark.kubernetes.executor.request.cores",
        has_driver_request_cores=False,
        driver_request_cores_property="",
        notes=[
            "Dynamic allocation is not supported on Kubernetes in Spark 2.4 (listed as Future Work in docs).",
            "Decommissioning is not available (added in Spark 3.1+).",
            "spark.kubernetes.driver.request.cores is not available (added in Spark 3.0).",
        ],
    ),
    SparkVersion.V3_X: VersionInfo(
        label="Spark 3.x",
        deprecated=False,
        docs_k8s_url="https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html",
        docs_config_url="https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html",
        docs_properties_anchor="#spark-properties",
        overhead_factor_property="spark.kubernetes.memoryOverheadFactor",
        default_jvm_overhead_factor=0.1,
        default_non_jvm_overhead_factor=0.4,
        min_overhead_mib=384,
        has_per_role_overhead_factor=True,
        per_role_overhead_factor_property="spark.executor.memoryOverheadFactor",
        has_dynamic_allocation_on_k8s=True,
        shuffle_tracking_property="spark.dynamicAllocation.shuffleTracking.enabled",
        shuffle_tracking_enabled_by_default=False,
        has_decommissioning=True,
        decommission_script_property="spark.kubernetes.decommission.script",
        decommission_label_property="spark.kubernetes.executor.decommissionLabel",
        executor_request_cores_property="spark.kubernetes.executor.request.cores",
        has_driver_request_cores=True,
        driver_request_cores_property="spark.kubernetes.driver.request.cores",
    ),
    SparkVersion.V4_X: VersionInfo(
        label="Spark 4.x",
        deprecated=False,
        docs_k8s_url="https://spark.apache.org/docs/4.0.0/running-on-kubernetes.html",
        docs_config_url="https://spark.apache.org/docs/4.0.0/configuration.html",
        docs_properties_anchor="#spark-properties",
        overhead_factor_property="spark.kubernetes.memoryOverheadFactor",
        default_jvm_overhead_factor=0.1,
        default_non_jvm_overhead_factor=0.4,
        min_overhead_mib=384,
        has_per_role_overhead_factor=True,
        per_role_overhead_factor_property="spark.executor.memoryOverheadFactor",
        has_dynamic_allocation_on_k8s=True,
        shuffle_tracking_property="spark.dynamicAllocation.shuffleTracking.enabled",
        shuffle_tracking_enabled_by_default=False,
        has_decommissioning=True,
        decommission_script_property="spark.kubernetes.decommission.script",
        decommission_label_property="spark.kubernetes.executor.decommissionLabel",
        executor_request_cores_property="spark.kubernetes.executor.request.cores",
        has_driver_request_cores=True,
        driver_request_cores_property="spark.kubernetes.driver.request.cores",
    ),
}


def get_version_info(version: SparkVersion) -> VersionInfo:
    return VERSIONS[version]


def get_docs_url(version: SparkVersion, anchor: str = "") -> str:
    info = VERSIONS[version]
    url = info.docs_k8s_url
    if anchor:
        url += anchor
    else:
        url += info.docs_properties_anchor
    return url


def get_config_docs_url(version: SparkVersion, anchor: str = "") -> str:
    info = VERSIONS[version]
    url = info.docs_config_url
    if anchor:
        url += anchor
    return url
