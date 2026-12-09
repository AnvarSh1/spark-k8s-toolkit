import { describe, it, expect } from 'vitest';
import { buildSparkSubmitArgs, submitInputSchema } from '../src/jobs/arg-builder.js';
import type { Config } from '../src/config.js';

const baseConfig: Config = {
  port: 8420,
  host: '127.0.0.1',
  dbPath: ':memory:',
  namespace: 'default',
  defaultServiceAccount: 'spark',
  sparkSubmitPath: 'spark-submit',
  logRetainLines: 10000,
  labelPrefix: 'tuyerelab.dev',
};

const baseInput = {
  name: 'my-job',
  namespace: 'spark-ns',
  image: 'spark:3.5.0',
  mainApplicationFile: 'local:///opt/app.jar',
  serviceAccount: 'spark',
  config: {},
};

describe('submitInputSchema', () => {
  it('accepts valid input', () => {
    const result = submitInputSchema.safeParse(baseInput);
    expect(result.success).toBe(true);
  });

  it('rejects empty name', () => {
    const result = submitInputSchema.safeParse({ ...baseInput, name: '' });
    expect(result.success).toBe(false);
  });

  it('rejects non-spark config key', () => {
    const result = submitInputSchema.safeParse({
      ...baseInput,
      config: { 'not.spark.key': 'val' },
    });
    expect(result.success).toBe(false);
  });

  it('rejects shell injection in config value', () => {
    const result = submitInputSchema.safeParse({
      ...baseInput,
      config: { 'spark.foo': 'val\x00bar' },
    });
    expect(result.success).toBe(false);
  });

  it('accepts mainClass when provided', () => {
    const result = submitInputSchema.safeParse({
      ...baseInput,
      mainClass: 'org.example.Main',
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid image reference', () => {
    const result = submitInputSchema.safeParse({
      ...baseInput,
      image: 'INVALID IMAGE!!',
    });
    expect(result.success).toBe(false);
  });
});

describe('buildSparkSubmitArgs', () => {
  it('builds correct args array', () => {
    const input = submitInputSchema.parse(baseInput);
    const { args } = buildSparkSubmitArgs(input, 'https://k8s.local:6443', 'run-1', 'job-1', baseConfig);

    expect(args[0]).toBe('--master');
    expect(args[1]).toBe('k8s://https://k8s.local:6443');
    expect(args[2]).toBe('--deploy-mode');
    expect(args[3]).toBe('cluster');
    expect(args[4]).toBe('--name');
    expect(args[5]).toBe('my-job');
    expect(args[args.length - 1]).toBe('local:///opt/app.jar');
  });

  it('includes --class when mainClass set', () => {
    const input = submitInputSchema.parse({ ...baseInput, mainClass: 'com.example.App' });
    const { args } = buildSparkSubmitArgs(input, 'https://k8s.local:6443', 'run-1', 'job-1', baseConfig);

    const classIdx = args.indexOf('--class');
    expect(classIdx).toBeGreaterThan(-1);
    expect(args[classIdx + 1]).toBe('com.example.App');
  });

  it('omits --class when no mainClass', () => {
    const input = submitInputSchema.parse(baseInput);
    const { args } = buildSparkSubmitArgs(input, 'https://k8s.local:6443', 'run-1', 'job-1', baseConfig);
    expect(args.includes('--class')).toBe(false);
  });

  it('sets tuyere labels on driver and executor', () => {
    const input = submitInputSchema.parse(baseInput);
    const { args } = buildSparkSubmitArgs(input, 'https://k8s.local:6443', 'run-1', 'job-1', baseConfig);

    const confValues = args.filter((_, i) => i > 0 && args[i - 1] === '--conf');
    const labelConfs = confValues.filter((v) => v.includes('tuyerelab.dev'));

    expect(labelConfs.length).toBe(4);
    expect(labelConfs.some((c) => c.includes('driver.label.tuyerelab.dev/job-id=job-1'))).toBe(true);
    expect(labelConfs.some((c) => c.includes('driver.label.tuyerelab.dev/run-id=run-1'))).toBe(true);
    expect(labelConfs.some((c) => c.includes('executor.label.tuyerelab.dev/job-id=job-1'))).toBe(true);
    expect(labelConfs.some((c) => c.includes('executor.label.tuyerelab.dev/run-id=run-1'))).toBe(true);
  });

  it('user config overrides defaults', () => {
    const input = submitInputSchema.parse({
      ...baseInput,
      config: { 'spark.kubernetes.namespace': 'custom-ns' },
    });
    const { args } = buildSparkSubmitArgs(input, 'https://k8s.local:6443', 'run-1', 'job-1', baseConfig);

    const confValues = args.filter((_, i) => i > 0 && args[i - 1] === '--conf');
    const nsConfs = confValues.filter((v) => v.startsWith('spark.kubernetes.namespace='));
    expect(nsConfs[nsConfs.length - 1]).toBe('spark.kubernetes.namespace=custom-ns');
  });

  it('appends application args after the application file', () => {
    const input = submitInputSchema.parse({
      ...baseInput,
      args: ['100', '--output', '/tmp/out'],
    });
    const { args } = buildSparkSubmitArgs(input, 'https://k8s.local:6443', 'run-1', 'job-1', baseConfig);

    const appFileIdx = args.indexOf('local:///opt/app.jar');
    expect(appFileIdx).toBeGreaterThan(-1);
    expect(args[appFileIdx + 1]).toBe('100');
    expect(args[appFileIdx + 2]).toBe('--output');
    expect(args[appFileIdx + 3]).toBe('/tmp/out');
  });

  it('defaults args to empty array', () => {
    const input = submitInputSchema.parse(baseInput);
    const { args } = buildSparkSubmitArgs(input, 'https://k8s.local:6443', 'run-1', 'job-1', baseConfig);

    const appFileIdx = args.indexOf('local:///opt/app.jar');
    expect(appFileIdx).toBe(args.length - 1);
  });
});

describe('args validation', () => {
  it('accepts valid args', () => {
    const result = submitInputSchema.safeParse({
      ...baseInput,
      args: ['100', 'hello world', '/path/to/file.txt'],
    });
    expect(result.success).toBe(true);
  });

  it('rejects args with null bytes', () => {
    const result = submitInputSchema.safeParse({
      ...baseInput,
      args: ['valid', 'has\x00null'],
    });
    expect(result.success).toBe(false);
  });

  it('rejects args with control characters', () => {
    const result = submitInputSchema.safeParse({
      ...baseInput,
      args: ['valid', 'has\x1bescseq'],
    });
    expect(result.success).toBe(false);
  });

  it('rejects args with newlines (command injection)', () => {
    const result = submitInputSchema.safeParse({
      ...baseInput,
      args: ['100\n; rm -rf /'],
    });
    expect(result.success).toBe(false);
  });

  it('rejects too many args', () => {
    const result = submitInputSchema.safeParse({
      ...baseInput,
      args: Array(65).fill('x'),
    });
    expect(result.success).toBe(false);
  });

  it('accepts up to 64 args', () => {
    const result = submitInputSchema.safeParse({
      ...baseInput,
      args: Array(64).fill('x'),
    });
    expect(result.success).toBe(true);
  });

  it('rejects args longer than 4096 chars', () => {
    const result = submitInputSchema.safeParse({
      ...baseInput,
      args: ['a'.repeat(4097)],
    });
    expect(result.success).toBe(false);
  });

  it('allows shell metacharacters (passed as separate argv, not shell-expanded)', () => {
    const result = submitInputSchema.safeParse({
      ...baseInput,
      args: ['$HOME', '$(whoami)', '`id`', 'a && b', 'a | b', 'a; b'],
    });
    expect(result.success).toBe(true);
  });

  it('args are separate argv entries, not concatenated', () => {
    const input = submitInputSchema.parse({
      ...baseInput,
      args: ['arg with spaces', '--flag=value'],
    });
    const { args } = buildSparkSubmitArgs(input, 'https://k8s.local:6443', 'run-1', 'job-1', baseConfig);

    const appFileIdx = args.indexOf('local:///opt/app.jar');
    expect(args[appFileIdx + 1]).toBe('arg with spaces');
    expect(args[appFileIdx + 2]).toBe('--flag=value');
  });
});
