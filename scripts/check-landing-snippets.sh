#!/usr/bin/env bash
# Verify landing page quick-start snippets match docs/guide/getting-started.md
set -euo pipefail

DOCS="docs/guide/getting-started.md"
LANDING="landing/index.html"

fail=0

# CLI snippet: check the documented install + usage command
if ! grep -q 'pip install tuyere' "$LANDING"; then
  echo "FAIL: Landing CLI snippet missing 'pip install tuyere'"
  fail=1
fi

# Helm snippet: check OCI chart URL from brand/sites.json
CHART_URL=$(python3 -c "import json; print(json.load(open('brand/sites.json'))['urls']['chart'])" 2>/dev/null || echo "")
if [ -z "$CHART_URL" ]; then
  echo "FAIL: brand/sites.json missing urls.chart"
  fail=1
elif ! grep -q "$CHART_URL" "$LANDING"; then
  echo "FAIL: Landing Helm snippet missing chart URL ($CHART_URL)"
  fail=1
fi
if ! grep -q "$CHART_URL" "$DOCS"; then
  echo "FAIL: Docs getting-started missing chart URL ($CHART_URL)"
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


if [ $fail -eq 0 ]; then
  echo "Landing snippets match docs."
else
  exit 1
fi
