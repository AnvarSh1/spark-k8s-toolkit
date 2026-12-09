#!/usr/bin/env node
// Reads CHANGELOG.md from repo root, transforms it into a VitePress page
// with version anchors, release links, and image tags, and generates an Atom feed.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const changelogSrc = readFileSync(resolve(root, 'CHANGELOG.md'), 'utf-8');

// Transform CHANGELOG.md into the index page
const lines = changelogSrc.split('\n');
const output = [];
const versions = [];

for (const line of lines) {
  // Match version headers: ## [0.1.0] - 2026-12-09
  const versionMatch = line.match(/^## \[(\d+\.\d+\.\d+)\] - (\d{4}-\d{2}-\d{2})/);
  if (versionMatch) {
    const [, version, date] = versionMatch;
    versions.push({ version, date });
    output.push(`## ${version} {#v${version.replace(/\./g, '-')}}`);
    output.push('');
    output.push(`**${date}** · [GitHub Release](https://github.com/AnvarSh1/tuyere/releases/tag/v${version}) · \`ghcr.io/anvarsh1/tuyere:${version}\``);
    output.push('');
    continue;
  }

  // Skip the link definitions at the bottom
  if (line.match(/^\[.*\]:\s*https:/)) continue;

  // Skip the top-level title (we'll add our own)
  if (line === '# Changelog') {
    output.push('# Release Notes');
    continue;
  }

  // Skip [Unreleased] header
  if (line.match(/^## \[Unreleased\]/)) continue;

  output.push(line);
}

// Write the index page
writeFileSync(resolve(__dirname, 'index.md'), output.join('\n'));

// Generate Atom feed
const feedEntries = versions.map(({ version, date }) => {
  return `  <entry>
    <title>Tuyere ${version}</title>
    <link href="https://changelog.tuyerelab.dev/#v${version.replace(/\./g, '-')}"/>
    <id>https://changelog.tuyerelab.dev/#v${version.replace(/\./g, '-')}</id>
    <updated>${date}T00:00:00Z</updated>
    <summary>Tuyere ${version} released.</summary>
  </entry>`;
}).join('\n');

const feed = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Tuyere Release Notes</title>
  <link href="https://changelog.tuyerelab.dev/"/>
  <link rel="self" href="https://changelog.tuyerelab.dev/feed.xml"/>
  <id>https://changelog.tuyerelab.dev/</id>
  <updated>${versions[0]?.date ?? new Date().toISOString().slice(0, 10)}T00:00:00Z</updated>
${feedEntries}
</feed>
`;

mkdirSync(resolve(__dirname, 'public'), { recursive: true });
writeFileSync(resolve(__dirname, 'public', 'feed.xml'), feed);

console.log(`Generated changelog page with ${versions.length} version(s) and Atom feed.`);
