# What is Tuyere?

Tuyere is an open-source toolkit for sizing and tuning Apache Spark on Kubernetes. It helps you:

- **Right-size executor pods** — calculate memory overhead, pod memory requests, and executors per node
- **Lint Spark config** — catch misconfigurations before submission with version-aware rules
- **Manage Spark jobs** — submit, track, kill, and schedule jobs via REST API or console UI
- **Estimate costs** — compare on-demand vs spot pricing for your cluster

## Components

| Component | What it does |
|-----------|-------------|
| **Calculator** ([toolkit.tuyerelab.dev](https://toolkit.tuyerelab.dev)) | Static site — pod packing math, config generation, cost estimation |
| **CLI** (`tuyere`) | Same calculations as terminal flags with table/JSON output |
| **Control Plane** | Fastify + SQLite server — submit, track, and schedule Spark jobs on K8s |
| **Console** | Browser UI for the control plane — job management, templates, log viewer |
| **Helm Chart** | Deploy the control plane with RBAC, auth, and ingress |

## Why the name?

A tuyere is the nozzle that feeds air to a blast furnace — the small piece that makes the whole thing work efficiently. That is what this tool does for Spark on Kubernetes: it helps you feed the right resources to your cluster so nothing is wasted.

## Principles

- **No telemetry, no tracking, no ads, no paid services**
- **No external fonts or scripts** — everything runs locally
- **Single-user / small-team** — not a multi-tenant platform
- **Version-aware** — Spark 2.4, 3.x, and 4.x with correct properties and docs links
- **Transparent** — every formula and linter rule links to its source; unverified claims are labelled
