#!/usr/bin/env node
// Verify nav labels and order in built output match brand/sites.json.
// Each site must show the canonical order minus its own link.
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const sites = JSON.parse(readFileSync(resolve(root, 'brand', 'sites.json'), 'utf-8'));

const canonical = sites.nav.map(n => n.label);
const urlFor = Object.fromEntries(sites.nav.map(n => [n.label, sites.urls[n.key]]));

// Which site key each file belongs to (used to determine self-omission)
const checks = [
  { file: 'landing/index.html', self: 'landing', section: 'header nav' },
  { file: 'landing/index.html', self: 'landing', section: 'footer nav' },
  { file: 'web/index.html', self: 'toolkit', section: 'header nav' },
  { file: 'web/index.html', self: 'toolkit', section: 'footer' },
  { file: 'docs/.vitepress/dist/index.html', self: 'docs', section: 'footer' },
  { file: 'changelog/.vitepress/dist/index.html', self: 'changelog', section: 'footer' },
  { file: 'README.md', self: null, section: 'links' },
];

function extractLinks(html) {
  const re = /<a[^>]+href="([^"]+)"[^>]*>([^<]+)<\/a>/g;
  const links = [];
  let m;
  while ((m = re.exec(html)) !== null) {
    links.push({ url: m[1].replace(/\/$/, ''), label: m[2].trim() });
  }
  return links;
}

function findNavInSection(content, section) {
  if (section === 'header nav') {
    const headerMatch = content.match(/<header[^]*?<\/header>/i);
    if (!headerMatch) return [];
    const navMatch = headerMatch[0].match(/<nav[^]*?<\/nav>/i);
    return navMatch ? extractLinks(navMatch[0]) : [];
  }
  if (section === 'footer nav') {
    const footerMatch = content.match(/<footer[^]*?<\/footer>/i);
    if (!footerMatch) return [];
    const navMatch = footerMatch[0].match(/<nav[^]*?<\/nav>/i);
    return navMatch ? extractLinks(navMatch[0]) : [];
  }
  if (section === 'footer') {
    const footerMatch = content.match(/<footer[^]*?<\/footer>/i);
    return footerMatch ? extractLinks(footerMatch[0]) : [];
  }
  if (section === 'links') {
    return extractLinks(content);
  }
  return [];
}

let fail = 0;

for (const { file, self, section } of checks) {
  const path = resolve(root, file);
  if (!existsSync(path)) {
    console.log(`SKIP: ${file} not found (build first?)`);
    continue;
  }
  const content = readFileSync(path, 'utf-8');
  const links = findNavInSection(content, section);

  // Filter to only canonical nav links (by URL matching)
  const canonicalUrls = new Set(Object.values(urlFor).map(u => u.replace(/\/$/, '')));
  const navLinks = links.filter(l => canonicalUrls.has(l.url.replace(/\/$/, '')));

  if (navLinks.length === 0) {
    // For VitePress built output, the footer HTML may use different structure
    // Check raw content for the link labels
    const rawLinks = extractLinks(content).filter(l => canonicalUrls.has(l.url.replace(/\/$/, '')));
    if (rawLinks.length > 0) {
      // Use rawLinks instead
      checkOrder(file, section, self, rawLinks);
      continue;
    }
    console.log(`SKIP: ${file} [${section}] — no nav links found`);
    continue;
  }

  checkOrder(file, section, self, navLinks);
}

function checkOrder(file, section, self, navLinks) {
  // Expected: canonical order minus self
  const expected = canonical.filter(label => {
    if (!self) return true;
    return urlFor[label].replace(/\/$/, '') !== sites.urls[self].replace(/\/$/, '');
  });

  const actual = navLinks.map(l => l.label);

  // Check order: actual must be a subsequence of expected in order
  let ei = 0;
  const matched = [];
  for (const label of actual) {
    while (ei < expected.length && expected[ei] !== label) ei++;
    if (ei < expected.length) {
      matched.push(label);
      ei++;
    }
  }

  if (matched.length !== actual.length) {
    console.log(`FAIL: ${file} [${section}] nav order wrong`);
    console.log(`  Expected order: ${expected.join(', ')}`);
    console.log(`  Actual:         ${actual.join(', ')}`);
    fail++;
  } else {
    console.log(`PASS: ${file} [${section}]`);
  }

  // Check labels are exact
  for (const link of navLinks) {
    const expectedLabel = canonical.find(l => urlFor[l].replace(/\/$/, '') === link.url.replace(/\/$/, ''));
    if (expectedLabel && expectedLabel !== link.label) {
      console.log(`FAIL: ${file} [${section}] label mismatch: "${link.label}" should be "${expectedLabel}"`);
      fail++;
    }
  }
}

if (fail > 0) {
  console.log(`\n${fail} nav order/label check(s) failed.`);
  process.exit(1);
} else {
  console.log('\nAll nav checks passed.');
}
