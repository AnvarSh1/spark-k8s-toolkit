# Tuyere — Build Plan

## Phase 0: Rebrand, Brand Assets and Custom Domain

### 0.1 Shared constants
- Create `web/src/brand.ts` with product name, tagline, site URL (`https://toolkit.tuyerelab.dev`), umbrella domain (`tuyerelab.dev`), repo URL (`https://github.com/AnvarSh1/tuyere`)
- All HTML, footer, meta tags, README, CLI help text read from or reference these constants
- Add a test that greps for hardcoded values outside the constants file

### 0.2 Brand assets
- Copy logo kit into `docs/brand/` (originals untouched in ~/Downloads)
- Favicon files (SVG, 16/32/48 PNG, apple-touch-icon) → `web/public/`
- Generate `favicon.ico` from 48px PNG if `sips`/`convert` available, else note as missing
- Create `web/public/site.webmanifest` with icons and theme color
- Add `<link>` tags per kit README snippet
- Logo in site header: light/dark variants via `<picture>` or CSS `prefers-color-scheme`
- Logo in README header via GitHub `<picture>` syntax
- `docs/brand/README.md` documenting the kit origin and usage

### 0.3 URL and domain updates
- CNAME file: `toolkit.tuyerelab.dev` (was `toolkit.tuyere.dev`)
- Canonical URL, OG URL, all absolute links → new domain
- Vite base: `/` (already done), configurable via `VITE_BASE_URL` env var
- Git remote already points to `AnvarSh1/tuyere`
- Grep and replace all remaining `spark-k8s-toolkit` references in files

### 0.4 Package and CLI rename
- Python core: `tuyere` (pyproject.toml name, package dir rename `spark_k8s_toolkit` → `tuyere`)
- Python CLI: `tuyere-cli`, binary `tuyere`, deprecated alias `spark-k8s` if feasible
- Web package.json: `@tuyere/web` (private)
- npm names `tuyere`, `@tuyere/core`, `@tuyere/cli` all available

### 0.5 README, CONTRIBUTING, issue templates
- Full README rewrite with Tuyere branding, logo header, "Why the name" section
- ASF disclaimer in README and UI footer
- Update CONTRIBUTING.md with new repo URLs and package names
- Update issue template

### 0.6 Hardcoded-value test
- Test that scans source files for the old name, old URLs, and hardcoded brand values outside the constants module

### 0.7 Verify
- All existing tests pass
- TypeScript builds clean
- `vite build` output has CNAME, all favicons, correct asset paths
- Serve locally and verify favicon, logo, links

---

## Phase 1: Control Plane

### 1.1 Package scaffolding (packages/control-plane, packages/console)
- SQLite schema, config handling, Fastify server skeleton

### 1.2 Argument builder and submit
- spark-submit argument builder with injection prevention
- Run tracking via K8s pod watch
- Kill via driver pod deletion
- Unit tests with fake spark-submit

### 1.3 Validate-and-apply endpoint
- POST /api/validate using existing linter + calculator
- Extend LintFinding with optional structured fix field
- Apply endpoint that modifies config

### 1.4 Console UI
- Submit page (form + properties editor + validate panel + packing preview)
- Jobs list with filters and status
- Job detail (state, config, pods, logs, Spark UI link, run history)

### 1.5 Logs and Spark UI proxy
- SSE log streaming from K8s API
- Spark UI proxy through K8s pod/service proxy

### 1.6 Templates and schedules
- CRUD for job templates with named parameters
- Cron scheduler (in-process, single replica)
- Concurrency and missed-run policies

### 1.7 Deployment
- Dockerfile (multi-stage, pinned Spark + JRE)
- Helm chart (deploy/helm) with RBAC, PVC, optional auth
- `tuyere serve` command for local mode

### 1.8 Integration test
- kind-based CI workflow
- SparkPi submission test
- Separate from Pages deploy workflow

### 1.9 Documentation
- README control plane section
- docs/VERIFY.md for unverified claims
- CONTRIBUTING updates
