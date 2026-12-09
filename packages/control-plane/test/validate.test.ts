import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerValidateRoute } from '../src/routes/validate.js';

let app: FastifyInstance;

beforeEach(async () => {
  app = Fastify();
  registerValidateRoute(app);
  await app.ready();
});

afterEach(async () => {
  await app.close();
});

describe('POST /api/validate', () => {
  it('returns findings for bad config', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/validate',
      payload: {
        config: {
          'spark.executor.cores': '8',
          'spark.executor.memory': '8g',
          'spark.executor.memoryOverhead': '100m',
          'spark.dynamicAllocation.enabled': 'true',
        },
        sparkVersion: '3.x',
        jobType: 'jvm',
      },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();

    expect(body.summary.errors).toBeGreaterThan(0);
    expect(body.summary.warnings).toBeGreaterThan(0);

    const rules = body.findings.map((f: { rule: string }) => f.rule);
    expect(rules).toContain('cores-too-high');
    expect(rules).toContain('overhead-too-low');
    expect(rules).toContain('dynamic-no-shuffle');
  });

  it('returns structured fixes', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/validate',
      payload: {
        config: {
          'spark.executor.cores': '8',
        },
        sparkVersion: '3.x',
      },
    });

    const body = res.json();
    const coresHigh = body.findings.find((f: { rule: string }) => f.rule === 'cores-too-high');
    expect(coresHigh).toBeTruthy();
    expect(coresHigh.fix).toBeTruthy();
    expect(coresHigh.fix.property).toBe('spark.executor.cores');
    expect(coresHigh.fix.value).toBe('5');
    expect(coresHigh.fix.heuristic).toBe(true);
  });

  it('applies all fixes when applyFixes=true', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/validate',
      payload: {
        config: {
          'spark.executor.cores': '8',
          'spark.executor.memory': '8g',
          'spark.dynamicAllocation.enabled': 'true',
        },
        sparkVersion: '3.x',
        applyFixes: true,
      },
    });

    const body = res.json();
    expect(body.fixedConfig).toBeTruthy();
    expect(body.fixedConfig['spark.executor.cores']).toBe('5');
    expect(body.fixedConfig['spark.dynamicAllocation.shuffleTracking.enabled']).toBe('true');
    expect(body.appliedRules).toContain('cores-too-high');
    expect(body.appliedRules).toContain('dynamic-no-shuffle');
  });

  it('applies only selected rules when applyFixes is array', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/validate',
      payload: {
        config: {
          'spark.executor.cores': '8',
          'spark.dynamicAllocation.enabled': 'true',
        },
        sparkVersion: '3.x',
        applyFixes: ['cores-too-high'],
      },
    });

    const body = res.json();
    expect(body.fixedConfig['spark.executor.cores']).toBe('5');
    expect(body.fixedConfig['spark.dynamicAllocation.shuffleTracking.enabled']).toBeUndefined();
    expect(body.appliedRules).toEqual(['cores-too-high']);
  });

  it('returns clean result for valid config', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/validate',
      payload: {
        config: {
          'spark.executor.cores': '4',
          'spark.executor.memory': '8g',
          'spark.driver.memory': '2g',
        },
        sparkVersion: '3.x',
      },
    });

    const body = res.json();
    expect(body.summary.errors).toBe(0);
  });

  it('detects version-specific issues', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/validate',
      payload: {
        config: {
          'spark.dynamicAllocation.shuffleTracking.enabled': 'true',
        },
        sparkVersion: '2.4',
      },
    });

    const body = res.json();
    const notInVersion = body.findings.find((f: { rule: string }) => f.rule === 'property-not-in-version');
    expect(notInVersion).toBeTruthy();
    expect(notInVersion.propertyName).toBe('spark.dynamicAllocation.shuffleTracking.enabled');
  });

  it('detects pyspark-specific issues', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/validate',
      payload: {
        config: {
          'spark.executor.memory': '8g',
          'spark.executor.memoryOverheadFactor': '0.1',
        },
        sparkVersion: '3.x',
        jobType: 'pyspark',
      },
    });

    const body = res.json();
    const pysparkLow = body.findings.find((f: { rule: string }) => f.rule === 'pyspark-low-overhead');
    expect(pysparkLow).toBeTruthy();
    expect(pysparkLow.fix?.value).toBe('0.4');
  });
});
