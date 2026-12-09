import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { createDb } from '../src/db/database.js';
import { Repo } from '../src/db/repo.js';
import { registerJobRoutes } from '../src/routes/jobs.js';
import { registerTemplateRoutes } from '../src/routes/templates.js';
import { registerScheduleRoutes } from '../src/routes/schedules.js';
import { registerRunStatusRoute } from '../src/routes/run-status.js';
import { RunTracker } from '../src/jobs/tracker.js';
import { registerSecurityMiddleware } from '../src/middleware/security.js';
import type { Config } from '../src/config.js';
import type { Db } from '../src/db/database.js';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const config: Config = {
  port: 0,
  host: '127.0.0.1',
  dbPath: ':memory:',
  namespace: 'default',
  defaultServiceAccount: 'spark',
  sparkSubmitPath: resolve(__dirname, 'fake-spark-submit.sh'),
  logRetainLines: 10000,
  labelPrefix: 'tuyerelab.dev',
};

let app: FastifyInstance;
let db: Db;
let repo: Repo;

beforeEach(async () => {
  db = createDb(':memory:');
  repo = new Repo(db);
  app = Fastify();
  const tracker = new RunTracker(config, repo, { pollIntervalMs: 60000 });
  registerJobRoutes(app, repo, config);
  registerTemplateRoutes(app, repo);
  registerScheduleRoutes(app, repo);
  registerRunStatusRoute(app, repo, tracker);
  await app.ready();
});

afterEach(async () => {
  await app.close();
});

describe('Jobs API', () => {
  const validJob = {
    name: 'pi-calc',
    namespace: 'default',
    image: 'spark:3.5.0',
    mainClass: 'org.apache.spark.examples.SparkPi',
    mainApplicationFile: 'local:///opt/spark/examples/jars/spark-examples.jar',
    serviceAccount: 'spark',
    config: {},
  };

  it('POST /api/jobs creates a job', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/jobs', payload: validJob });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.name).toBe('pi-calc');
    expect(body.id).toBeTruthy();
  });

  it('GET /api/jobs lists jobs', async () => {
    await app.inject({ method: 'POST', url: '/api/jobs', payload: validJob });
    const res = await app.inject({ method: 'GET', url: '/api/jobs' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toHaveLength(1);
  });

  it('GET /api/jobs/:id returns 404 for missing', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/jobs/nonexistent' });
    expect(res.statusCode).toBe(404);
  });

  it('POST /api/jobs rejects invalid input', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/jobs',
      payload: { ...validJob, name: '' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('POST /api/jobs/:id/submit creates a run', async () => {
    const createRes = await app.inject({ method: 'POST', url: '/api/jobs', payload: validJob });
    const jobId = createRes.json().id;

    const submitRes = await app.inject({ method: 'POST', url: `/api/jobs/${jobId}/submit` });
    expect(submitRes.statusCode).toBe(201);
    expect(submitRes.json().runId).toBeTruthy();
    expect(submitRes.json().driverPod).toMatch(/^test-driver-/);
  });

  it('GET /api/jobs/:id/runs lists runs', async () => {
    const createRes = await app.inject({ method: 'POST', url: '/api/jobs', payload: validJob });
    const jobId = createRes.json().id;

    await app.inject({ method: 'POST', url: `/api/jobs/${jobId}/submit` });

    const runsRes = await app.inject({ method: 'GET', url: `/api/jobs/${jobId}/runs` });
    expect(runsRes.statusCode).toBe(200);
    expect(runsRes.json()).toHaveLength(1);
    expect(runsRes.json()[0].state).toBe('PENDING');
  });
});

describe('Templates API', () => {
  it('full CRUD cycle', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/templates',
      payload: { name: 'pi', description: 'SparkPi', spec: '{}', parameters: '[]' },
    });
    expect(createRes.statusCode).toBe(201);
    const id = createRes.json().id;

    const getRes = await app.inject({ method: 'GET', url: `/api/templates/${id}` });
    expect(getRes.json().name).toBe('pi');

    const updateRes = await app.inject({
      method: 'PUT',
      url: `/api/templates/${id}`,
      payload: { name: 'pi-v2' },
    });
    expect(updateRes.json().name).toBe('pi-v2');

    const deleteRes = await app.inject({ method: 'DELETE', url: `/api/templates/${id}` });
    expect(deleteRes.json().deleted).toBe(true);

    const listRes = await app.inject({ method: 'GET', url: '/api/templates' });
    expect(listRes.json()).toHaveLength(0);
  });
});

describe('Run Status API', () => {
  it('GET /api/runs/:id/status returns run state', async () => {
    const job = repo.createJob({
      name: 'test', namespace: 'default', image: 'spark:3.5.0',
      main_class: null, main_application_file: 'local:///opt/app.jar',
      service_account: 'spark', spark_version: '3.x', job_type: 'jvm',
      config: '{}', args: '[]', template_id: null,
    });
    const run = repo.createRun(job.id, '{}', false);
    repo.updateRun(run.id, { state: 'RUNNING', driver_pod: 'driver-x' });

    const res = await app.inject({ method: 'GET', url: `/api/runs/${run.id}/status` });
    expect(res.statusCode).toBe(200);
    expect(res.json().state).toBe('RUNNING');
    expect(res.json().driverPod).toBe('driver-x');
  });

  it('GET /api/runs/:id/status returns 404 for missing', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/runs/nonexistent/status' });
    expect(res.statusCode).toBe(404);
  });
});

describe('Auth middleware (bearer)', () => {
  let authApp: FastifyInstance;
  const TEST_TOKEN = 'test-secret-token-1234567';

  beforeEach(async () => {
    const authConfig: Config = { ...config, authToken: TEST_TOKEN };
    const authDb = createDb(':memory:');
    const authRepo = new Repo(authDb);
    authApp = Fastify();
    registerSecurityMiddleware(authApp, authConfig);
    authApp.get('/api/health', async () => ({ status: 'ok' }));
    authApp.get('/api/jobs', async () => []);
    await authApp.ready();
  });

  afterEach(async () => {
    await authApp.close();
  });

  it('allows /api/health without token', async () => {
    const res = await authApp.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
  });

  it('rejects /api/jobs without token', async () => {
    const res = await authApp.inject({ method: 'GET', url: '/api/jobs' });
    expect(res.statusCode).toBe(401);
  });

  it('rejects /api/jobs with wrong token', async () => {
    const res = await authApp.inject({
      method: 'GET', url: '/api/jobs',
      headers: { authorization: 'Bearer wrong-token' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('allows /api/jobs with correct token', async () => {
    const res = await authApp.inject({
      method: 'GET', url: '/api/jobs',
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
    });
    expect(res.statusCode).toBe(200);
  });

  it('rejects mismatched host header on non-health endpoints', async () => {
    const res = await authApp.inject({
      method: 'GET', url: '/api/jobs',
      headers: { host: 'evil.example.com', authorization: `Bearer test-token-123` },
    });
    expect(res.statusCode).toBe(421);
  });

  it('allows any host on /api/health (K8s probes use pod IP)', async () => {
    const res = await authApp.inject({
      method: 'GET', url: '/api/health',
      headers: { host: '10.244.0.6:8420' },
    });
    expect(res.statusCode).toBe(200);
  });

  it('allows localhost host header', async () => {
    const res = await authApp.inject({
      method: 'GET', url: '/api/health',
      headers: { host: 'localhost:8420' },
    });
    expect(res.statusCode).toBe(200);
  });
});
