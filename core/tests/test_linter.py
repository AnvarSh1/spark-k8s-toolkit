from spark_k8s_toolkit.linter import lint_config, parse_spark_config, detect_job_type_from_config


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


class TestDetectJobType:
    def test_python_type(self):
        assert detect_job_type_from_config("type: Python") == "pyspark"

    def test_py_main_file(self):
        assert detect_job_type_from_config("mainApplicationFile: s3://bucket/app.py") == "pyspark"

    def test_no_match(self):
        assert detect_job_type_from_config("spark.executor.cores=4") is None


class TestLintConfig:
    def test_clean_config_no_warnings(self):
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

    def test_pyspark_low_overhead_factor(self):
        findings = lint_config(
            {"spark.executor.memory": "8g", "spark.executor.memoryOverheadFactor": "0.1"},
            job_type="pyspark",
        )
        rules = [f.rule for f in findings]
        assert "pyspark-low-overhead" in rules

    def test_pyspark_low_explicit_overhead(self):
        findings = lint_config(
            {"spark.executor.memory": "8192m", "spark.executor.memoryOverhead": "500m"},
            job_type="pyspark",
        )
        rules = [f.rule for f in findings]
        assert "pyspark-low-overhead" in rules

    def test_pyspark_ok_overhead(self):
        findings = lint_config(
            {"spark.executor.memory": "8192m", "spark.executor.memoryOverheadFactor": "0.4"},
            job_type="pyspark",
        )
        rules = [f.rule for f in findings]
        assert "pyspark-low-overhead" not in rules

    def test_cores_exceed_limit_no_request_error(self):
        findings = lint_config({
            "spark.executor.cores": "4",
            "spark.kubernetes.executor.limit.cores": "2",
        })
        matches = [f for f in findings if f.rule == "cores-exceed-limit"]
        assert len(matches) == 1
        assert matches[0].severity == "error"
        assert "request.cores is unset" in matches[0].message

    def test_cores_exceed_limit_request_within_warning(self):
        findings = lint_config({
            "spark.executor.cores": "8",
            "spark.kubernetes.executor.request.cores": "4",
            "spark.kubernetes.executor.limit.cores": "5",
        })
        matches = [f for f in findings if f.rule == "cores-exceed-limit"]
        assert len(matches) == 1
        assert matches[0].severity == "warning"
        assert "throttled" in matches[0].message

    def test_request_cores_exceed_limit_error(self):
        findings = lint_config({
            "spark.executor.cores": "4",
            "spark.kubernetes.executor.request.cores": "5",
            "spark.kubernetes.executor.limit.cores": "3",
        })
        matches = [f for f in findings if f.rule == "cores-exceed-limit"]
        assert len(matches) == 1
        assert matches[0].severity == "error"
        assert "API server will reject" in matches[0].message

    def test_shuffle_partitions_low(self):
        findings = lint_config({
            "spark.executor.cores": "4",
            "spark.executor.instances": "20",
            "spark.sql.shuffle.partitions": "8",
        })
        rules = [f.rule for f in findings]
        assert "shuffle-partitions-low" in rules

    def test_shuffle_partitions_ok(self):
        findings = lint_config({
            "spark.executor.cores": "4",
            "spark.executor.instances": "20",
            "spark.sql.shuffle.partitions": "200",
        })
        rules = [f.rule for f in findings]
        assert "shuffle-partitions-low" not in rules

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

    def test_decommission_label_on_spark_24(self):
        findings = lint_config(
            {"spark.kubernetes.executor.decommissionLabel": "spark-role"},
            spark_version="2.4",
        )
        matches = [f for f in findings if f.rule == "property-not-in-version"]
        assert len(matches) == 1
        assert "decommissionLabel" in matches[0].message
        assert "3.3.0" in matches[0].message

    def test_decommission_label_on_spark_3x(self):
        findings = lint_config(
            {"spark.kubernetes.executor.decommissionLabel": "spark-role"},
            spark_version="3.x",
        )
        rules = [f.rule for f in findings]
        assert "property-not-in-version" not in rules

    def test_cores_too_high_heuristic_wording(self):
        findings = lint_config({"spark.executor.cores": "8"})
        match = [f for f in findings if f.rule == "cores-too-high"][0]
        assert "rule of thumb" in match.message.lower()

    def test_no_request_cores_neutral_wording(self):
        findings = lint_config({"spark.executor.cores": "4"})
        match = [f for f in findings if f.rule == "no-request-cores"][0]
        assert "fractional" not in match.message
        assert "over-provisioning" not in match.message

    def test_offheap_no_size(self):
        findings = lint_config({"spark.memory.offHeap.enabled": "true"})
        rules = [f.rule for f in findings]
        assert "offheap-no-size" in rules

    def test_memory_not_aligned_removed(self):
        findings = lint_config({"spark.executor.memory": "6000m"})
        rules = [f.rule for f in findings]
        assert "memory-not-aligned" not in rules

    def test_shuffle_partitions_high_warns_3x(self):
        findings = lint_config({
            "spark.executor.cores": "4",
            "spark.executor.instances": "20",
            "spark.sql.shuffle.partitions": "80000",
        }, spark_version="3.x")
        matches = [f for f in findings if f.rule == "shuffle-partitions-high"]
        assert len(matches) == 1
        assert matches[0].severity == "warning"
        assert "AQE" in matches[0].message

    def test_shuffle_partitions_high_warns_24(self):
        findings = lint_config({
            "spark.executor.cores": "4",
            "spark.executor.instances": "20",
            "spark.sql.shuffle.partitions": "80000",
        }, spark_version="2.4")
        matches = [f for f in findings if f.rule == "shuffle-partitions-high"]
        assert len(matches) == 1
        assert matches[0].severity == "warning"
        assert "AQE" not in matches[0].message

    def test_shuffle_partitions_8x_no_finding(self):
        findings = lint_config({
            "spark.executor.cores": "4",
            "spark.executor.instances": "20",
            "spark.sql.shuffle.partitions": "640",
        })
        rules = [f.rule for f in findings]
        assert "shuffle-partitions-high" not in rules
