#!/usr/bin/env bash
# Verify that site URLs in the five consumer sites match brand/sites.json.
# Any hard-coded tuyerelab.dev URL that does NOT appear in sites.json is flagged.
set -euo pipefail

SITES_JSON="brand/sites.json"

# Extract all allowed URLs from sites.json
allowed=$(grep -oE 'https://[a-zA-Z0-9._/-]+' "$SITES_JSON" | sort -u)

fail=0

# Files that must only use URLs from sites.json
targets=(
  "landing/index.html"
  "docs/.vitepress/config.mts"
  "changelog/.vitepress/config.mts"
  "web/index.html"
  "README.md"
)

for f in "${targets[@]}"; do
  if [ ! -f "$f" ]; then
    echo "SKIP: $f not found"
    continue
  fi
  # Find all tuyerelab.dev and github.com/AnvarSh1 URLs in the file
  urls=$(grep -oE 'https://[a-zA-Z0-9._/-]*tuyerelab\.dev[a-zA-Z0-9./_-]*|https://github\.com/AnvarSh1/tuyere' "$f" 2>/dev/null | sort -u || true)
  for url in $urls; do
    # Strip trailing slash for comparison
    clean="${url%/}"
    # Check if any allowed URL matches (with or without trailing slash)
    matched=0
    for a in $allowed; do
      a_clean="${a%/}"
      # Allow URLs that start with an allowed base (e.g. docs.tuyerelab.dev/guide/...)
      if [ "$clean" = "$a_clean" ] || [[ "$clean" == "$a_clean"/* ]]; then
        matched=1
        break
      fi
    done
    if [ $matched -eq 0 ]; then
      echo "FAIL: $f contains URL not in sites.json: $url"
      fail=1
    fi
  done
done

if [ $fail -eq 0 ]; then
  echo "All URLs match brand/sites.json."
else
  exit 1
fi
