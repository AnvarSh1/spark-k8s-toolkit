#!/usr/bin/env node
// WCAG AA contrast checker for brand/tokens.json — no dependencies.
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const tokens = JSON.parse(readFileSync(resolve(__dirname, '..', 'brand', 'tokens.json'), 'utf-8'));

function hexToRgb(hex) {
  hex = hex.replace('#', '');
  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ];
}

function luminance([r, g, b]) {
  const [rs, gs, bs] = [r, g, b].map(c => {
    c = c / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function contrastRatio(hex1, hex2) {
  const l1 = luminance(hexToRgb(hex1));
  const l2 = luminance(hexToRgb(hex2));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

let fail = 0;

function check(label, fg, bg, minRatio) {
  const ratio = contrastRatio(fg, bg);
  const pass = ratio >= minRatio;
  const mark = pass ? 'PASS' : 'FAIL';
  console.log(`  ${mark}: ${label} — ${ratio.toFixed(2)}:1 (need ${minRatio}:1) [${fg} on ${bg}]`);
  if (!pass) fail++;
}

for (const [mode, t] of Object.entries(tokens)) {
  console.log(`\n${mode.toUpperCase()} mode:`);

  // Normal text on bg: 4.5:1
  check('text on bg', t.text, t.bg, 4.5);
  check('text-secondary on bg', t['text-secondary'], t.bg, 4.5);

  // Links on bg: 4.5:1
  check('link on bg', t.link, t.bg, 4.5);

  // Button label on accent: 4.5:1
  check('accent-text on accent', t['accent-text'], t.accent, 4.5);

  // Semantic colors on bg: 3:1 (UI components / large text)
  check('success on bg', t.success, t.bg, 3);
  check('warning on bg', t.warning, t.bg, 3);
  check('error on bg', t.error, t.bg, 3);
  check('info on bg', t.info, t.bg, 3);

  // Semantic colors on surface: 3:1
  check('success on surface', t.success, t.surface, 3);
  check('warning on surface', t.warning, t.surface, 3);
  check('error on surface', t.error, t.surface, 3);
  check('info on surface', t.info, t.surface, 3);
}

if (fail > 0) {
  console.log(`\n${fail} contrast check(s) failed.`);
  process.exit(1);
} else {
  console.log('\nAll contrast checks passed.');
}
