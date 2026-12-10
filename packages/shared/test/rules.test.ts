import { describe, it, expect } from 'vitest';
import { RULES, RuleMeta } from '../src/index.js';
import { lintConfig } from '../src/index.js';

const REQUIRED_FIELDS: (keyof RuleMeta)[] = [
  'id', 'severity', 'title', 'summary', 'why', 'fix',
  'keys', 'sparkVersions', 'docsUrl',
  'triggerConfig', 'triggerSparkVersion', 'triggerJobType',
];

describe('rule metadata completeness', () => {
  it('has at least 13 rules', () => {
    expect(RULES.length).toBeGreaterThanOrEqual(13);
  });

  it('every rule has all required fields', () => {
    for (const rule of RULES) {
      for (const field of REQUIRED_FIELDS) {
        const val = rule[field];
        expect(val, `${rule.id} missing ${field}`).toBeDefined();
        if (typeof val === 'string') {
          expect(val.length, `${rule.id}.${field} is empty`).toBeGreaterThan(0);
        }
        if (Array.isArray(val)) {
          expect(val.length, `${rule.id}.${field} is empty array`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('rule IDs are unique', () => {
    const ids = RULES.map(r => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('rule IDs are kebab-case', () => {
    for (const rule of RULES) {
      expect(rule.id).toMatch(/^[a-z][a-z0-9-]+$/);
    }
  });

  it('severity is valid', () => {
    for (const rule of RULES) {
      expect(['error', 'warning', 'info']).toContain(rule.severity);
    }
  });

  it('docsUrl is a valid URL', () => {
    for (const rule of RULES) {
      expect(() => new URL(rule.docsUrl)).not.toThrow();
    }
  });

  it('triggerConfig actually fires the rule', () => {
    for (const rule of RULES) {
      const findings = lintConfig(
        rule.triggerConfig,
        rule.triggerSparkVersion,
        rule.triggerJobType,
      );
      const fired = findings.some(f => f.rule === rule.id);
      expect(fired, `triggerConfig for ${rule.id} did not fire the rule`).toBe(true);
    }
  });
});
