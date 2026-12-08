from spark_k8s_toolkit.linter import lint_config, parse_spark_config


class TestParseSparkConfig:
    def test_key_equals_value(self):
        text = "spark.executor.cores=4\nspark.executor.memory=8g"
        config = parse_spark_config(text)
        assert config["spark.executor.cores"] == "4"
        assert config["spark.executor.memory"] == "8g"

    def test_key_space_value(self):
        text = "spark.executor.cores 4"
        config = parse_spark_config(text)
        assert config["spark.executor.cores"] == "4"

    def test_ignores_comments(self):
        text = "# comment\nspark.executor.cores=4\n// another"
        config = parse_spark_config(text)
        assert len(config) == 1

    def test_ignores_non_spark_keys(self):
        text = "some.other.key=value\nspark.executor.cores=4"
        config = parse_spark_config(text)
        assert "some.other.key" not in config
        assert "spark.executor.cores" in config

    def test_quoted_values(self):
        text = '"spark.executor.memory" = "8192m"'
        config = parse_spark_config(text)
        assert config["spark.executor.memory"] == "8192m"


class TestLintConfig:
    def test_cores_too_high(self):
        findings = lint_config({"spark.executor.cores": "8"})
        rules = [f.rule for f in findings]
        assert "cores-too-high" in rules

    def test_cores_ok(self):
        findings = lint_config({"spark.executor.cores": "4"})
        rules = [f.rule for f in findings]
        assert "cores-too-high" not in rules

    def test_overhead_too_low(self):
        findings = lint_config({
            "spark.executor.memory": "8192m",
            "spark.executor.memoryOverhead": "200m",
        })
        rules = [f.rule for f in findings]
        assert "overhead-too-low" in rules

    def test_overhead_too_high(self):
        findings = lint_config({
            "spark.executor.memory": "4096m",
            "spark.executor.memoryOverhead": "4000m",
        })
        rules = [f.rule for f in findings]
        assert "overhead-too-high" in rules

    def test_dynamic_no_shuffle(self):
        findings = lint_config({
            "spark.dynamicAllocation.enabled": "true",
        })
        rules = [f.rule for f in findings]
        assert "dynamic-no-shuffle" in rules

    def test_dynamic_with_shuffle_tracking(self):
        findings = lint_config({
            "spark.dynamicAllocation.enabled": "true",
            "spark.dynamicAllocation.shuffleTracking.enabled": "true",
        })
        rules = [f.rule for f in findings]
        assert "dynamic-no-shuffle" not in rules

    def test_single_executor(self):
        findings = lint_config({"spark.executor.instances": "1"})
        rules = [f.rule for f in findings]
        assert "single-executor" in rules

    def test_single_executor_ok_with_dynamic(self):
        findings = lint_config({
            "spark.executor.instances": "1",
            "spark.dynamicAllocation.enabled": "true",
            "spark.dynamicAllocation.shuffleTracking.enabled": "true",
        })
        rules = [f.rule for f in findings]
        assert "single-executor" not in rules

    def test_offheap_no_size(self):
        findings = lint_config({
            "spark.memory.offHeap.enabled": "true",
        })
        rules = [f.rule for f in findings]
        assert "offheap-no-size" in rules

    def test_offheap_with_size(self):
        findings = lint_config({
            "spark.memory.offHeap.enabled": "true",
            "spark.memory.offHeap.size": "2048m",
        })
        rules = [f.rule for f in findings]
        assert "offheap-no-size" not in rules

    def test_no_driver_memory(self):
        findings = lint_config({"spark.executor.cores": "4"})
        rules = [f.rule for f in findings]
        assert "no-driver-memory" in rules

    def test_driver_memory_set(self):
        findings = lint_config({
            "spark.executor.cores": "4",
            "spark.driver.memory": "2g",
        })
        rules = [f.rule for f in findings]
        assert "no-driver-memory" not in rules

    def test_no_request_cores(self):
        findings = lint_config({"spark.executor.cores": "4"})
        rules = [f.rule for f in findings]
        assert "no-request-cores" in rules

    def test_request_cores_set(self):
        findings = lint_config({
            "spark.executor.cores": "4",
            "spark.kubernetes.executor.request.cores": "4",
        })
        rules = [f.rule for f in findings]
        assert "no-request-cores" not in rules

    def test_clean_config(self):
        findings = lint_config({
            "spark.executor.cores": "4",
            "spark.executor.memory": "8192m",
            "spark.executor.memoryOverhead": "1024m",
            "spark.executor.instances": "10",
            "spark.driver.memory": "2g",
            "spark.kubernetes.executor.request.cores": "4",
        })
        severities = [f.severity for f in findings]
        assert "error" not in severities
        assert "warning" not in severities
