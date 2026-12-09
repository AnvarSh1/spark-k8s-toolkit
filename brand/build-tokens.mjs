#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const tokens = JSON.parse(readFileSync(resolve(__dirname, 'tokens.json'), 'utf-8'));

function vars(obj, prefix = '') {
  return Object.entries(obj)
    .map(([k, v]) => `  --brand-${prefix}${k}: ${v};`)
    .join('\n');
}

const css = `/* Auto-generated from brand/tokens.json — do not edit by hand */
:root {
${vars(tokens.light)}
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
${vars(tokens.dark)}
    color-scheme: dark;
  }
}
:root[data-theme="dark"] {
${vars(tokens.dark)}
  color-scheme: dark;
}
`;

writeFileSync(resolve(__dirname, 'tokens.css'), css);
console.log('Generated brand/tokens.css');
