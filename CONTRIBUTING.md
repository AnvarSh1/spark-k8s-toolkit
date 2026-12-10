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

# CLI is included in core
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

**4. Mirror the rule in TypeScript** (`packages/shared/src/linter.ts`) with identical logic.

**5. Add a golden fixture** in `fixtures/linter/cases.json` so both implementations are tested against the same expected output.

**6. Build and test:**

```bash
cd packages/shared && npx vitest run  # golden fixture tests
cd web && npm run build               # verify no type errors
```

## What Makes a Good Pull Request

- **One rule or fix per PR.** Small, focused changes are easier to review.
- **Include a unit test** that covers both the trigger and the happy path.
- **Link to the Spark docs** section that supports the rule. If there is no docs backing, explain why and label it as a heuristic.
- **Mirror both implementations** — if you change the Python linter, update the shared TypeScript package too (`packages/shared/src/linter.ts`). Both `web/` and `packages/control-plane/` import from `@tuyere/shared`. Run the golden fixture tests to confirm parity: `cd packages/shared && npx vitest run` and `cd core && pytest tests/test_golden_fixtures.py -v`.
- **Verify claims** — if your rule references specific Spark version behavior, link to the docs. If you cannot confirm the exact version, set `unverified: true` in the property registry and add an entry to `docs/VERIFY.md`.

## Control Plane and Console

The control plane (`packages/control-plane`) is a Fastify + SQLite server. The console (`packages/console`) is a vanilla TypeScript/Vite UI.

### Running tests

```bash
cd packages/control-plane
npm test                    # all 62 tests
npx vitest run -t "submit"  # run tests matching "submit"
```

### Key files

- `packages/shared/` — shared TypeScript package (`@tuyere/shared`): linter, calculator, types, versions, presets. Used by both `web/` and `packages/control-plane/`.
- `src/jobs/arg-builder.ts` — **security-critical**: regex validation for spark-submit arguments. All user input passes through Zod + regex before reaching the child process.
- `src/middleware/security.ts` — Host validation, bearer token auth, constant-time comparison.
- `src/routes/spark-ui-proxy.ts` — Spark UI reverse proxy with CRLF injection and path traversal protection.
- `src/routes/validate.ts` — config validation endpoint, imports linter from `@tuyere/shared`.
- `src/jobs/tracker.ts` — RunTracker polls K8s pod phase. Accepts injectable `getPodPhase` for unit tests.
- `test/fake-spark-submit.sh` — shell script simulating spark-submit for tests without a real cluster.
- `fixtures/` — golden fixture files shared between Python and TypeScript parity tests.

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

## Release Flow

### 1. Bump versions

All three version files must match the tag:

| File | Field |
|------|-------|
| `core/pyproject.toml` | `version` |
| `helm/tuyere/Chart.yaml` | `version` and `appVersion` |

Update all three, add a `## [X.Y.Z] - YYYY-MM-DD` section to `CHANGELOG.md`, and commit.

### 2. Tag and push

```bash
git tag vX.Y.Z
git push origin main --tags
```

### 3. What runs on tag push

| Workflow | File | What it does |
|----------|------|-------------|
| **Publish to PyPI** | `publish-pypi.yml` | Builds wheel, tests on 3.10/3.12/3.13, publishes to PyPI (with `skip-existing` fallback). Pre-checks that pyproject.toml, Chart.yaml version/appVersion all match the tag. |
| **Publish** | `publish.yml` | Pushes multi-arch Docker image to `ghcr.io/anvarsh1/tuyere` and Helm chart to `oci://ghcr.io/anvarsh1/charts/tuyere`. Same version pre-check. |
| **Release** | `release.yml` | Creates a GitHub Release with notes extracted from `CHANGELOG.md`. |

### 4. What runs on push to main/dev and PRs

| Workflow | File | What it does |
|----------|------|-------------|
| **CI** | `ci.yml` | Runs tests per area with path filters. Only changed areas run. A `ci-gate` job succeeds only if all required jobs passed or were skipped — branch protection can require just this one check. |
| **Deploy Calculator** | `deploy.yml` | Builds and deploys the web calculator to GitHub Pages. Only runs when `web/**`, `packages/shared/**`, or `brand/**` change. |

### 5. Manual workflow dispatch

- `publish-pypi.yml` supports `workflow_dispatch` with a `testpypi` / `pypi` target selector for dry-run publishing.

### 6. Cloudflare Workers Build watch paths

Set these in the Cloudflare dashboard for each site:

| Site | Domain | Watch paths |
|------|--------|-------------|
| **Docs** | `docs.tuyerelab.dev` | `docs/**`, `brand/**`, `packages/shared/src/rules.ts` |
| **Changelog** | `changelog.tuyerelab.dev` | `changelog/**`, `brand/**`, `CHANGELOG.md` |
| **Landing** | `tuyerelab.dev` | `landing/**`, `brand/**` |

The calculator (`toolkit.tuyerelab.dev`) is deployed via GitHub Pages from `deploy.yml`, not Cloudflare.

## Reporting a Wrong or Missing Rule

If the linter gives bad advice or misses something, [open a GitHub issue](https://github.com/AnvarSh1/tuyere/issues/new) with:

- **Spark version** you selected (2.4, 3.x, or 4.x)
- **Job type** (JVM, PySpark, or R)
- **Config you pasted** (the full text from the linter input box)
- **What the tool said** (the finding message, or "no issues found")
- **What you expected** (the correct behavior, with a docs link if possible)
