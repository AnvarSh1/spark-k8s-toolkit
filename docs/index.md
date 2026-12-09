---
layout: home
hero:
  name: Tuyere
  text: Sizing and tuning for Apache Spark on Kubernetes
  tagline: Right-size executors, lint config, submit and manage jobs — no telemetry, no cloud accounts, no paid services.
  actions:
    - theme: brand
      text: Get Started
      link: /guide/getting-started
    - theme: alt
      text: API Reference
      link: /api/
    - theme: alt
      text: Live Calculator
      link: https://toolkit.tuyerelab.dev
features:
  - title: Pod Packing Calculator
    details: Calculates memory overhead, pod requests, executors per node, and wasted resources. Suggests tighter sizing.
  - title: Config Linter
    details: Version-aware rules for Spark 2.4, 3.x, and 4.x. Catches missing shuffle tracking, bad overhead, and more.
  - title: Job Management
    details: Submit, track, and kill Spark jobs via REST API. Stream logs, proxy into Spark UI, schedule recurring runs.
  - title: Helm Chart
    details: Deploy the control plane on K8s with RBAC, auth, ingress, and persistence. One command.
---
