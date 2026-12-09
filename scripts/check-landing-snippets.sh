#!/usr/bin/env bash
# Verify landing page quick-start snippets match docs/guide/getting-started.md
set -euo pipefail

DOCS="docs/guide/getting-started.md"
LANDING="landing/index.html"

fail=0

# CLI snippet: check the documented install + usage command
cli_doc=$(sed -n '/^cd core && pip install -e/,/^$/p' "$DOCS" | head -2)
if ! grep -q 'cd core.*pip install -e' "$LANDING"; then
  echo "FAIL: Landing CLI snippet missing 'cd core && pip install -e .'"
  fail=1
fi

# Helm snippet: check documented helm install command
if ! grep -q 'image.repository=ghcr.io/anvarsh1/tuyere' "$LANDING"; then
  echo "FAIL: Landing Helm snippet missing ghcr.io/anvarsh1/tuyere image"
  fail=1
fi

if ! grep -q '8420:8420' "$LANDING"; then
  echo "FAIL: Landing Helm snippet missing port 8420"
  fail=1
fi

# Should NOT contain npm install for CLI
if grep -q 'npm install -g @tuyere/cli' "$LANDING"; then
  echo "FAIL: Landing still contains npm install for CLI (not documented)"
  fail=1
fi

# Should NOT contain docker run snippet
if grep -q 'docker run.*-p.*3000' "$LANDING"; then
  echo "FAIL: Landing still contains undocumented docker run snippet"
  fail=1
fi

# Should NOT contain OCI chart reference
if grep -q 'oci://ghcr.io/anvarsh1/tuyere-chart' "$LANDING"; then
  echo "FAIL: Landing references unpublished OCI chart"
  fail=1
fi

if [ $fail -eq 0 ]; then
  echo "Landing snippets match docs."
else
  exit 1
fi
