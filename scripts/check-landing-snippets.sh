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


# Description consistency: brand/sites.json is source of truth
DESC=$(python3 -c "import json; print(json.load(open('brand/sites.json'))['description'])" 2>/dev/null || echo "")
TAGLINE=$(python3 -c "import json; print(json.load(open('brand/sites.json'))['tagline'])" 2>/dev/null || echo "")
if [ -z "$DESC" ]; then
  echo "FAIL: brand/sites.json missing description"
  fail=1
else
  for f in landing/index.html web/index.html README.md core/pyproject.toml helm/tuyere/Chart.yaml; do
    if ! grep -qF "$DESC" "$f"; then
      echo "FAIL: $f missing canonical description"
      fail=1
    fi
  done
fi

if [ $fail -eq 0 ]; then
  echo "Landing snippets and brand description match."
else
  exit 1
fi
