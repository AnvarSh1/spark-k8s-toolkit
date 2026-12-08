# Contributing

Thanks for your interest in improving the Spark-on-K8s Toolkit! This guide covers how to set up locally, add linter rules, and submit changes.

## Local Setup

```bash
# Clone
git clone https://github.com/AnvarSh1/spark-k8s-toolkit.git
cd spark-k8s-toolkit

# Python core + tests
cd core
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
pytest -v

# CLI (from repo root, with the core venv active)
cd ../cli
pip install -e .
spark-k8s --list-presets

# Web
cd ../web
npm install
npm run dev    # dev server at localhost:5173
npm run build  # production build with type-checking
```

## Project Principles

- **Pure calculation** — no backend, no LLM calls, no external API calls at runtime.
- **No tracking** — no ads, no analytics, no affiliate links.
- **Docs-linked** — every linter rule links to the Spark documentation for the selected version.
- **Labelled uncertainty** — anything not confirmed in the official Spark docs is labelled `unverified` in the property registry. Rules based on community wisdom (like "keep executor cores ≤ 5") are labelled as a "heuristic" in their message text.
- **Mirrored implementations** — the Python core and TypeScript web port must produce identical results.

## Adding a Linter Rule

Rules live in two mirrored files:

- **Python**: `core/spark_k8s_toolkit/linter.py`
- **TypeScript**: `web/src/linter.ts`

Version-specific property data is in `core/spark_k8s_toolkit/versions.py`.

### Rule anatomy

Each rule emits a `LintFinding` with these fields:

| Field | Description |
|-------|-------------|
| `rule` | Kebab-case id, e.g. `overhead-too-low` |
| `severity` | `error`, `warning`, or `info` |
| `message` | Human-readable explanation. If the rule is a heuristic, start with "Rule of thumb, not from the Spark docs:" |
| `property_name` | The `spark.*` property the rule is about |
| `docs_url` | Link to the Spark docs section for the selected version |

If a rule references a property that was introduced in a specific Spark version, add it to the `PROPERTY_REGISTRY` list at the top of `linter.py`. Set `unverified=True` if you could not confirm the exact version it was added.

### Worked example: adding a rule

Say you want to warn when `spark.executor.pyspark.memory` is set but the job type is JVM.

**1. Add the rule in Python** (`core/spark_k8s_toolkit/linter.py`):

```python
# --- pyspark-memory-on-jvm ---
pyspark_memory = _get_memory_mib(config, "spark.executor.pyspark.memory")
if pyspark_memory is not None and job_type == "jvm":
    findings.append(LintFinding(
        rule="pyspark-memory-on-jvm",
        severity="warning",
        message="spark.executor.pyspark.memory is set but job type is JVM. "
                "This memory is allocated only for PySpark workers and will be wasted.",
        property_name="spark.executor.pyspark.memory",
        docs_url=_docs(spark_version),
    ))
```

**2. Add a unit test** (`core/tests/test_linter.py`):

```python
def test_pyspark_memory_on_jvm(self):
    findings = lint_config(
        {"spark.executor.pyspark.memory": "512m"},
        job_type="jvm",
    )
    rules = [f.rule for f in findings]
    assert "pyspark-memory-on-jvm" in rules

def test_pyspark_memory_on_pyspark_ok(self):
    findings = lint_config(
        {"spark.executor.pyspark.memory": "512m"},
        job_type="pyspark",
    )
    rules = [f.rule for f in findings]
    assert "pyspark-memory-on-jvm" not in rules
```

**3. Run tests:**

```bash
cd core && pytest tests/test_linter.py -v
```

**4. Mirror the rule in TypeScript** (`web/src/linter.ts`) with identical logic.

**5. Build the web app** to verify no type errors:

```bash
cd web && npm run build
```

## What Makes a Good Pull Request

- **One rule or fix per PR.** Small, focused changes are easier to review.
- **Include a unit test** that covers both the trigger and the happy path.
- **Link to the Spark docs** section that supports the rule. If there is no docs backing, explain why and label it as a heuristic.
- **Mirror both implementations** — if you change the Python linter, update the TypeScript port too.

## Reporting a Wrong or Missing Rule

If the linter gives bad advice or misses something, [open a GitHub issue](https://github.com/AnvarSh1/spark-k8s-toolkit/issues/new) with:

- **Spark version** you selected (2.4, 3.x, or 4.x)
- **Job type** (JVM, PySpark, or R)
- **Config you pasted** (the full text from the linter input box)
- **What the tool said** (the finding message, or "no issues found")
- **What you expected** (the correct behavior, with a docs link if possible)
