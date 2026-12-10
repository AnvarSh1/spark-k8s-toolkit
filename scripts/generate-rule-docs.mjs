#!/usr/bin/env node
/**
 * Generate VitePress pages for each linter rule from the RULES registry.
 * Run: node scripts/generate-rule-docs.mjs
 * Output: docs/rules/<rule-id>.md + docs/rules/index.md
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

// Import rules from the TS source via a quick parse (avoid needing tsx/ts-node)
const rulesSource = readFileSync(resolve(root, 'packages/shared/src/rules.ts'), 'utf-8');

function parseRules(src) {
  // Extract the RULES array by evaluating a sanitised version
  // Strip the type annotations and export, wrap in a module-style getter
  let cleaned = src
    .replace(/export\s+interface\s+RuleMeta\s*\{[^}]+\}/s, '')
    .replace(/export\s+const\s+RULES:\s*RuleMeta\[\]\s*=/, 'var RULES =')
    .replace(/export\s+function\s+getRuleById[\s\S]*$/, '');
  // Use Function constructor to evaluate in isolated scope
  const fn = new Function(cleaned + '\nreturn RULES;');
  return fn();
}

const RULES = parseRules(rulesSource);

const rulesDir = resolve(root, 'docs/rules');
mkdirSync(rulesDir, { recursive: true });

const severityBadge = {
  error: '<Badge type="danger" text="error" />',
  warning: '<Badge type="warning" text="warning" />',
  info: '<Badge type="info" text="info" />',
};

const severityEmoji = { error: '🔴', warning: '🟡', info: '🔵' };

// Generate individual rule pages
for (const rule of RULES) {
  const configBlock = Object.entries(rule.triggerConfig)
    .map(([k, v]) => `${k}  ${v}`)
    .join('\n');

  let fixSection = `## How to fix\n\n${rule.fix}\n`;
  if (rule.fixedConfig) {
    const before = Object.entries(rule.triggerConfig)
      .map(([k, v]) => `${k}  ${v}`)
      .join('\n');
    const after = Object.entries(rule.fixedConfig)
      .map(([k, v]) => `${k}  ${v}`)
      .join('\n');
    fixSection = `## How to fix

${rule.fix}

**Before:**

\`\`\`properties
${before}
\`\`\`

**After:**

\`\`\`properties
${after}
\`\`\`
`;
  }

  const keysLinks = rule.keys
    .map(k => `[\`${k}\`](${rule.docsUrl})`)
    .join(' · ');

  const versions = rule.sparkVersions.join(', ');

  const md = `---
title: "${rule.title}"
---

# ${rule.title} ${severityBadge[rule.severity]}

**Rule ID:** \`${rule.id}\`

${rule.summary}

## What it detects

${rule.why}

**Example config that triggers this rule:**

\`\`\`properties
${configBlock}
\`\`\`

${fixSection}

## Applies to

Spark versions: ${versions}

## Related keys

${keysLinks}

[Official Spark documentation](${rule.docsUrl})
`;

  writeFileSync(resolve(rulesDir, `${rule.id}.md`), md);
}

// Generate index page grouped by severity
const groups = { error: [], warning: [], info: [] };
for (const rule of RULES) {
  groups[rule.severity].push(rule);
}

let indexMd = `---
title: "Linter Rules"
---

# Linter Rules

The config linter checks Spark configuration for common misconfigurations. Rules are version-aware (Spark 2.4, 3.x, 4.x) and severity-graded.

**${RULES.length} rules** across 3 severity levels.

## Severity Levels

| Level | Meaning |
|-------|---------|
| ${severityBadge.error} | Will cause job failure or K8s pod rejection |
| ${severityBadge.warning} | Likely to cause performance problems or OOMKilled pods |
| ${severityBadge.info} | Suggestion for better behaviour or explicitness |

`;

for (const [severity, label] of [['error', 'Errors'], ['warning', 'Warnings'], ['info', 'Info']]) {
  if (groups[severity].length === 0) continue;
  indexMd += `## ${label}\n\n`;
  indexMd += `| Rule | Summary |\n|------|--------|\n`;
  for (const rule of groups[severity]) {
    indexMd += `| [${rule.title}](./${rule.id}) | ${rule.summary} |\n`;
  }
  indexMd += '\n';
}

indexMd += `## Auto-Fix

Some rules include a suggested fix (a config property and value). The calculator UI and console show an "Apply fix" button that sets the property in the config textarea.
`;

writeFileSync(resolve(rulesDir, 'index.md'), indexMd);

console.log(`Generated ${RULES.length} rule pages + index in docs/rules/`);
