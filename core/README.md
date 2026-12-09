# Tuyere

Sizing and tuning for Apache Spark on Kubernetes.

Tuyere calculates executor pod memory requests, executors-per-node packing,
wasted resources, and generates ready-to-use Spark config and
SparkApplication YAML. It also lints existing Spark configurations for
common misconfigurations.

## Install

```bash
pip install tuyere
```

## CLI

```bash
# Calculate sizing with an EC2 preset
tuyere --preset m5.2xlarge --cores 4 --executor-memory 8192 --executors 20

# PySpark job with custom overhead
tuyere --preset r5.2xlarge --cores 2 --executor-memory 4096 \
  --job-type pyspark --overhead-factor 0.5 --executors 50

# Dynamic allocation
tuyere --preset m5.4xlarge --cores 4 --executor-memory 8192 \
  --allocation dynamic --min-executors 2 --initial-executors 10 --max-executors 100

# JSON output
tuyere --preset m5.xlarge --cores 2 --executor-memory 4096 --executors 5 --json

# Lint a config file
tuyere --lint spark-defaults.conf --spark-version 3.x --job-type pyspark

# List presets
tuyere --list-presets
```

## Library

```python
from tuyere import calculate
from tuyere.types import CalculatorInput, ExecutorConfig, NodeSpec, SparkVersion

result = calculate(CalculatorInput(
    node=NodeSpec(vcpu=8, memory_mib=32768),
    executor=ExecutorConfig(cores=4, memory_mib=8192),
    spark_version=SparkVersion.V3_X,
    job_type="jvm",
    allocation_mode="static",
    executor_count=20,
))

print(result.executors_per_node)
print(result.config_snippet)
```

## Web calculator

No install needed — open [toolkit.tuyerelab.dev](https://toolkit.tuyerelab.dev).

## Links

- [Documentation](https://docs.tuyerelab.dev)
- [Release notes](https://changelog.tuyerelab.dev)
- [Source](https://github.com/AnvarSh1/tuyere)

## License

MIT
