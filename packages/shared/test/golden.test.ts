import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { calculate, lintConfig } from '../src/index.js';

const fixturesDir = resolve(import.meta.dirname, '../../../fixtures');

interface CalcFixture {
  name: string;
  input: Parameters<typeof calculate>[0];
  expected: {
    overheadMib: number;
    podMemoryMib: number;
    executorsPerNode: number;
    wastedCpu: number;
    wastedMemoryMib: number;
    nodesNeeded: number | null;
    nodesAtPeak: number | null;
  };
}

interface LintFixture {
  name: string;
  config: Record<string, string>;
  sparkVersion: string;
  jobType: string;
  expectedRules: string[];
  actualFindings: { rule: string; severity: string; hasFix: boolean }[];
}

describe('calculator golden fixtures', () => {
  const cases: CalcFixture[] = JSON.parse(
    readFileSync(resolve(fixturesDir, 'calculator/cases.json'), 'utf-8'),
  );

  for (const c of cases) {
    it(c.name, () => {
      const result = calculate(c.input);
      expect(result.overheadMib).toBe(c.expected.overheadMib);
      expect(result.podMemoryMib).toBe(c.expected.podMemoryMib);
      expect(result.executorsPerNode).toBe(c.expected.executorsPerNode);
      expect(result.wastedCpu).toBeCloseTo(c.expected.wastedCpu, 2);
      expect(result.wastedMemoryMib).toBe(c.expected.wastedMemoryMib);
      expect(result.nodesNeeded).toBe(c.expected.nodesNeeded);
      expect(result.nodesAtPeak).toBe(c.expected.nodesAtPeak);
    });
  }
});

describe('linter golden fixtures', () => {
  const cases: LintFixture[] = JSON.parse(
    readFileSync(resolve(fixturesDir, 'linter/cases.json'), 'utf-8'),
  );

  for (const c of cases) {
    it(c.name, () => {
      const findings = lintConfig(c.config, c.sparkVersion, c.jobType);
      const rules = findings.map(f => f.rule);

      for (const expected of c.expectedRules) {
        expect(rules).toContain(expected);
      }

      if (c.expectedRules.length === 0) {
        expect(findings).toHaveLength(0);
      }

      for (const af of c.actualFindings) {
        const found = findings.find(f => f.rule === af.rule);
        expect(found).toBeDefined();
        expect(found!.severity).toBe(af.severity);
        expect(!!found!.fix).toBe(af.hasFix);
      }
    });
  }
});
