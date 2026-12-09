import { describe, it, expect, beforeEach } from 'vitest';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDb } from '../src/db/database.js';
import { Repo } from '../src/db/repo.js';
import { submitJob } from '../src/jobs/submit.js';
import { submitInputSchema } from '../src/jobs/arg-builder.js';
import type { Config } from '../src/config.js';
import type { Db } from '../src/db/database.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fakeSparkSubmit = resolve(__dirname, 'fake-spark-submit.sh');

const baseConfig: Config = {
  port: 8420,
  host: '127.0.0.1',
  dbPath: ':memory:',
  namespace: 'default',
  defaultServiceAccount: 'spark',
  sparkSubmitPath: fakeSparkSubmit,
  logRetainLines: 10000,
  labelPrefix: 'tuyerelab.dev',
};

let db: Db;
let repo: Repo;

beforeEach(() => {
  db = createDb(':memory:');
  repo = new Repo(db);
});

describe('submitJob with fake spark-submit', () => {
  it('creates run, invokes spark-submit, extracts driver pod', async () => {
    const job = repo.createJob({
      name: 'pi-calc',
      namespace: 'default',
      image: 'spark:3.5.0',
      main_class: 'org.apache.spark.examples.SparkPi',
      main_application_file: 'local:///opt/spark/examples/jars/spark-examples.jar',
      service_account: 'spark',
      spark_version: '3.x',
      job_type: 'jvm',
      config: '{}',
      args: '[]',
      template_id: null,
    });

    const input = submitInputSchema.parse({
      name: job.name,
      namespace: job.namespace,
      image: job.image,
      mainClass: job.main_class,
      mainApplicationFile: job.main_application_file,
      serviceAccount: job.service_account,
      config: {},
    });

    const result = await submitJob(input, job.id, 'https://k8s.local:6443', baseConfig, repo);

    expect(result.error).toBeUndefined();
    expect(result.runId).toBeTruthy();
    expect(result.driverPod).toMatch(/^test-driver-/);

    const run = repo.getRun(result.runId);
    expect(run?.state).toBe('PENDING');
    expect(run?.driver_pod).toMatch(/^test-driver-/);
  });

  it('records failure when spark-submit fails', async () => {
    const failConfig: Config = {
      ...baseConfig,
      sparkSubmitPath: fakeSparkSubmit,
    };

    const job = repo.createJob({
      name: 'bad-job',
      namespace: 'default',
      image: 'spark:3.5.0',
      main_class: null,
      main_application_file: 'local:///opt/bad.jar',
      service_account: 'spark',
      spark_version: '3.x',
      job_type: 'jvm',
      config: '{}',
      args: '[]',
      template_id: null,
    });

    const input = submitInputSchema.parse({
      name: job.name,
      namespace: job.namespace,
      image: job.image,
      mainApplicationFile: job.main_application_file,
      serviceAccount: job.service_account,
      config: {},
    });

    // Set env to trigger failure
    const origEnv = process.env.FAKE_SPARK_SUBMIT_FAIL;
    process.env.FAKE_SPARK_SUBMIT_FAIL = '1';
    try {
      const result = await submitJob(input, job.id, 'https://k8s.local:6443', failConfig, repo);

      expect(result.error).toBeTruthy();
      expect(result.error).toContain('SparkException');

      const run = repo.getRun(result.runId);
      expect(run?.state).toBe('FAILED');
      expect(run?.finished_at).toBeTruthy();
    } finally {
      if (origEnv === undefined) {
        delete process.env.FAKE_SPARK_SUBMIT_FAIL;
      } else {
        process.env.FAKE_SPARK_SUBMIT_FAIL = origEnv;
      }
    }
  });

  it('handles missing spark-submit binary', async () => {
    const badConfig: Config = {
      ...baseConfig,
      sparkSubmitPath: '/nonexistent/spark-submit',
    };

    const job = repo.createJob({
      name: 'test-job',
      namespace: 'default',
      image: 'spark:3.5.0',
      main_class: null,
      main_application_file: 'local:///opt/app.jar',
      service_account: 'spark',
      spark_version: '3.x',
      job_type: 'jvm',
      config: '{}',
      args: '[]',
      template_id: null,
    });

    const input = submitInputSchema.parse({
      name: job.name,
      namespace: job.namespace,
      image: job.image,
      mainApplicationFile: job.main_application_file,
      serviceAccount: job.service_account,
      config: {},
    });

    const result = await submitJob(input, job.id, 'https://k8s.local:6443', badConfig, repo);

    expect(result.error).toBeTruthy();
    const run = repo.getRun(result.runId);
    expect(run?.state).toBe('FAILED');
  });
});
