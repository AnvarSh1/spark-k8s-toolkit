#!/usr/bin/env bash
set -euo pipefail

# Verify that the RBAC verbs documented in docs/helm/rbac.md match
# the verbs in helm/tuyere/templates/rbac.yaml.
#
# Extracts verb lists from both files and compares them.

TEMPLATE="helm/tuyere/templates/rbac.yaml"
DOC="docs/helm/rbac.md"
FAIL=0

extract_template_verbs() {
  # Extracts "resource: [verbs]" pairs from the YAML template,
  # skipping Helm template lines. Groups by the Role comment above.
  grep -E '^\s+resources:|^\s+verbs:' "$TEMPLATE" \
    | paste - - \
    | sed 's/.*resources: \["\(.*\)"\].*verbs: \["\(.*\)"\]/\1|\2/' \
    | sed 's/", "/ /g' \
    | sort
}

extract_doc_verbs() {
  # Extracts "resource | verbs | ..." lines from the markdown table
  grep -E '^\| (pods|services|configmaps|nodes)' "$DOC" \
    | sed 's/| /|/g; s/ |/|/g' \
    | awk -F'|' '{gsub(/, /, " ", $3); print $2"|"$3}' \
    | sort
}

TEMPLATE_VERBS=$(extract_template_verbs)
DOC_VERBS=$(extract_doc_verbs)

if [ "$TEMPLATE_VERBS" != "$DOC_VERBS" ]; then
  echo "RBAC docs do not match template!"
  echo ""
  echo "Template (helm/tuyere/templates/rbac.yaml):"
  echo "$TEMPLATE_VERBS"
  echo ""
  echo "Docs (docs/helm/rbac.md):"
  echo "$DOC_VERBS"
  FAIL=1
fi

if [ "$FAIL" -eq 1 ]; then
  echo ""
  echo "Update docs/helm/rbac.md to match the template."
  exit 1
fi

echo "RBAC docs match template."
