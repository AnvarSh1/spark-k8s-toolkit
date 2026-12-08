# Contributing

Thanks for your interest in improving Tuyere! This guide covers how to set up locally, add linter rules, and submit changes.

## Local Setup

```bash
# Clone
git clone https://github.com/AnvarSh1/tuyere.git
cd tuyere

# Python core + tests
cd core
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
pytest -v

# CLI (from repo root, with the core venv active)
cd ../cli
pip install -e .
tuyere --list-presets

# Web
cd ../web
npm install
npm run dev    # dev server at localhost:5173
npm run build  # production build with type-checking

# Control plane
cd ../packages/control-plane
npm install
npm test       # 47 unit tests
npm run dev    # dev server at localhost:8420

# Console
cd ../packages/console
npm install
npm run dev    # dev server at localhost:8421 (proxies /api to control plane)
npm run build  # production build
```

## Project Principles

- **Pure calculation** — no backend, no LLM calls, no external API calls at runtime.
- **No tracking** — no ads, no analytics, no affiliate links.
- **Docs-linked** — every linter rule links to the Spark documentation for the selected version.
- **Labelled uncertainty** — anything not confirmed in the official Spark docs is labelled `unverified` in the property registry. Rules based on community wisdom (like "keep executor cores ≤ 5") are labelled as a "heuristic" in their message text.
- **Mirrored implementations** — the Python core and TypeScript web port must produce identical results.

## Adding a Linter Rule

Rules live in two mirrored files:

- **Python**: `core/tuyere/linter.py`
- **TypeScript**: `web/src/linter.ts`

Version-specific property data is in `core/tuyere/versions.py`.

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

**1. Add the rule in Python** (`core/tuyere/linter.py`):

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
- **Mirror both implementations** — if you change the Python linter, update the TypeScript port too. The control-plane linter (`packages/control-plane/src/linter.ts`) is a port of the web linter with added structured fix support — keep all three in sync.
- **Verify claims** — if your rule references specific Spark version behavior, link to the docs. If you cannot confirm the exact version, set `unverified: true` in the property registry and add an entry to `docs/VERIFY.md`.

## Control Plane and Console

The control plane (`packages/control-plane`) is a Fastify + SQLite server. The console (`packages/console`) is a vanilla TypeScript/Vite UI.

### Running tests

```bash
cd packages/control-plane
npm test                    # all 47 tests
npx vitest run -t "submit"  # run tests matching "submit"
```

### Key files

- `src/jobs/arg-builder.ts` — **security-critical**: regex validation for spark-submit arguments. All user input passes through Zod + regex before reaching the child process.
- `src/linter.ts` — port of `web/src/linter.ts` with structured fix support. Keep in sync.
- `src/jobs/tracker.ts` — RunTracker polls K8s pod phase. Accepts injectable `getPodPhase` for unit tests.
- `test/fake-spark-submit.sh` — shell script simulating spark-submit for tests without a real cluster.

### Docker and Helm

```bash
# Build image (from repo root)
docker build -f packages/control-plane/Dockerfile -t tuyere/control-plane:test .

# Lint Helm chart
helm lint helm/tuyere
helm template test helm/tuyere --debug

# Full integration test (needs kind + docker)
./scripts/kind-integration-test.sh
```

## Reporting a Wrong or Missing Rule

If the linter gives bad advice or misses something, [open a GitHub issue](https://github.com/AnvarSh1/tuyere/issues/new) with:

- **Spark version** you selected (2.4, 3.x, or 4.x)
- **Job type** (JVM, PySpark, or R)
- **Config you pasted** (the full text from the linter input box)
- **What the tool said** (the finding message, or "no issues found")
- **What you expected** (the correct behavior, with a docs link if possible)
