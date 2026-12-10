# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.4] - 2026-12-10

### Fixed

- Docker build: copy `brand/sites.json` into build context for control-plane import

## [0.2.3] - 2026-12-10

### Changed

- Unified product description across all sites, package metadata, and Helm chart
- VitePress configs and control-plane now read description from `brand/sites.json`
- Brand consistency check (`check-landing-snippets.sh`) now verifies description matches everywhere
- Added sitemaps and `robots.txt` to docs, changelog, and toolkit sites

### Added

- Docker image OCI description label in publish workflow

## [0.2.2] - 2026-12-10

### Added

- Helm chart published as OCI artifact at `oci://ghcr.io/anvarsh1/charts/tuyere`
- CI: helm template tests with ingress and auth secret enabled
- CI: chart packaging step

### Changed

- Chart.yaml version and appVersion now track release tags
- OCI chart URL added to `brand/sites.json`

## [0.2.1] - 2026-12-10

### Changed

- Merged `tuyere-cli` into the `tuyere` core distribution — single `pip install tuyere` now provides both the library and the `tuyere` console script
- Install commands in docs, landing page, and README now use `pip install tuyere`

### Added

- Complete PyPI package metadata: readme, license, urls, classifiers, keywords
- `python -m tuyere` support via `__main__.py`
- `__version__` attribute on the `tuyere` package
- CI job: build wheel and test in isolated venv across Python 3.10/3.12/3.13
- PyPI publish workflow with OIDC Trusted Publishing (no secrets)
- WCAG AA contrast checker script (`scripts/check-contrast.mjs`)
- Nav order/label consistency checker (`scripts/check-nav-order.mjs`)
- Canonical nav order and unified footer across all five sites
- Brand color tokens with dark-mode contrast fix (`accent-text` for buttons)

### Fixed

- Dark-mode button text contrast: `accent-text` changed from `#ffffff` to `#1b1b1f` for 6.03:1 ratio on orange accent

### Removed

- Separate `tuyere-cli` distribution (`cli/` directory)

## [0.1.0] - 2026-12-09

Initial release of Tuyere — sizing, tuning, and job management for Apache Spark on Kubernetes.

### Added

#### Calculator and Linter

- Pod packing calculator: memory overhead, pod memory request, executors per node, nodes needed, wasted resources
- Cost estimator: on-demand vs spot pricing with user-provided $/hr values
- Config linter with 13 version-aware rules for Spark 2.4, 3.x, and 4.x
- Cloud presets for AWS (EKS), Azure (AKS), and GCP (GKE) instance types
- Ready-to-paste Spark config and SparkApplication YAML generation
- Auto-fix suggestions for linter findings

#### CLI

- `tuyere` CLI with the same calculations as the web calculator
- Flags for presets, custom node specs, dynamic allocation, cost estimation
- Table and JSON output formats
- Config file linting via `--lint`

#### Control Plane

- Job management: create, list, submit, and kill Spark jobs via REST API
- Application arguments passed as safe argv entries (no shell expansion)
- Run tracking: SUBMITTING, PENDING, RUNNING, SUCCEEDED, FAILED, KILLED states
- Config validation before submission with version-aware linter rules
- Driver pod log streaming via Server-Sent Events
- Reusable job templates with parameterized placeholders
- Cron-based job scheduling with concurrency policies (allow, skip, replace)
- Cluster node info endpoint for allocatable resources
- Reverse-proxy into driver pod Spark UI via K8s port-forward
- Console UI: vanilla TypeScript/Vite SPA with job management, templates, schedules, log viewer

#### Security

- Optional bearer token authentication (`TUYERE_AUTH_TOKEN`, minimum 24 characters)
- Cookie-based auth via `POST /api/login` with HttpOnly, SameSite=Strict session cookie
- CSRF protection: `X-Tuyere` header required on non-GET cookie-authenticated requests
- Login rate limiting: 10 failed attempts per minute per IP, then 429 with Retry-After
- Host header validation (DNS rebinding protection) with configurable allowed hosts
- Spark UI proxy path validation (traversal, CRLF, control characters)

#### Deployment

- Docker image with Spark 4.0.0, OpenJDK 17, and Node.js (`ghcr.io/anvarsh1/tuyere`)
- Multi-platform builds: linux/amd64 and linux/arm64
- Helm chart with RBAC (namespace-scoped Role, optional ClusterRole for node listing)
- Spark driver ServiceAccount and Role creation
- Ingress support with auth guard (fails rendering without auth secret)
- PVC-backed SQLite persistence
- NOTES.txt with auth configuration warnings
- Automated kind-based integration test (`scripts/kind-integration-test.sh`)

#### Documentation

- VitePress docs site with guide, API reference, Helm chart reference
- Verification status document (docs/VERIFY.md) for all Spark behavior claims
- Linter rules catalog with severity, source, and auto-fix documentation

### Fixed

- Spark 4.0 uses fabric8 server-side apply (PATCH), requiring patch verb in RBAC roles
- In-cluster K8s auth for spark-submit (CA cert and token paths)
- Driver pod discovery by label when spark-submit output lacks pod name

[unreleased]: https://github.com/AnvarSh1/tuyere/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/AnvarSh1/tuyere/releases/tag/v0.1.0
