from spark_k8s_toolkit.types import SparkVersion
from spark_k8s_toolkit.versions import VERSIONS, get_docs_url, get_version_info


class TestVersionData:
    def test_all_versions_present(self):
        for v in SparkVersion:
            assert v in VERSIONS

    def test_all_have_docs_urls(self):
        for v, info in VERSIONS.items():
            assert info.docs_k8s_url.startswith("http"), f"{v} missing K8s docs URL"
            assert info.docs_config_url.startswith("http"), f"{v} missing config docs URL"

    def test_overhead_factors_positive(self):
        for v, info in VERSIONS.items():
            assert info.default_jvm_overhead_factor > 0
            assert info.default_non_jvm_overhead_factor > 0
            assert info.default_non_jvm_overhead_factor >= info.default_jvm_overhead_factor

    def test_min_overhead_384(self):
        for v, info in VERSIONS.items():
            assert info.min_overhead_mib == 384

    def test_v2_4_deprecated(self):
        info = get_version_info(SparkVersion.V2_4)
        assert info.deprecated is True

    def test_v3_x_not_deprecated(self):
        info = get_version_info(SparkVersion.V3_X)
        assert info.deprecated is False

    def test_v2_4_no_dynamic_allocation(self):
        info = get_version_info(SparkVersion.V2_4)
        assert info.has_dynamic_allocation_on_k8s is False

    def test_v3_x_has_dynamic_allocation(self):
        info = get_version_info(SparkVersion.V3_X)
        assert info.has_dynamic_allocation_on_k8s is True

    def test_v2_4_no_decommissioning(self):
        info = get_version_info(SparkVersion.V2_4)
        assert info.has_decommissioning is False

    def test_v3_x_has_decommissioning(self):
        info = get_version_info(SparkVersion.V3_X)
        assert info.has_decommissioning is True

    def test_v2_4_no_driver_request_cores(self):
        info = get_version_info(SparkVersion.V2_4)
        assert info.has_driver_request_cores is False

    def test_docs_url_has_anchor(self):
        url = get_docs_url(SparkVersion.V3_X)
        assert "#" in url

    def test_v2_4_has_executor_request_cores(self):
        info = get_version_info(SparkVersion.V2_4)
        assert info.executor_request_cores_property == "spark.kubernetes.executor.request.cores"
