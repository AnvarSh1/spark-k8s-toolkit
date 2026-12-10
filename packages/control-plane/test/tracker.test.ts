import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createDb } from '../src/db/database.js';
import { Repo } from '../src/db/repo.js';
import { RunTracker } from '../src/jobs/tracker.js';
import type { Config } from '../src/config.js';
import type { Db } from '../src/db/database.js';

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

let db: Db;
let repo: Repo;

function createTestJob() {
  return repo.createJob({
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
}

beforeEach(() => {
  db = createDb(':memory:');
  repo = new Repo(db);
});

describe('RunTracker', () => {
  it('transitions run from PENDING to RUNNING', async () => {
    const job = createTestJob();
    const run = repo.createRun(job.id, '{}', false);
    repo.updateRun(run.id, { state: 'PENDING', driver_pod: 'driver-abc' });

    const mockGetPodPhase = vi.fn().mockResolvedValue('Running');

    const tracker = new RunTracker(baseConfig, repo, {
      pollIntervalMs: 100,
      getPodPhase: mockGetPodPhase,
    });

    await tracker.poll();

    const updated = repo.getRun(run.id);
    expect(updated?.state).toBe('RUNNING');
    expect(mockGetPodPhase).toHaveBeenCalledWith(baseConfig, 'default', 'driver-abc');
  });

  it('transitions run to SUCCEEDED and sets finished_at', async () => {
    const job = createTestJob();
    const run = repo.createRun(job.id, '{}', false);
    repo.updateRun(run.id, { state: 'RUNNING', driver_pod: 'driver-abc' });

    const tracker = new RunTracker(baseConfig, repo, {
      getPodPhase: vi.fn().mockResolvedValue('Succeeded'),
    });

    await tracker.poll();

    const updated = repo.getRun(run.id);
    expect(updated?.state).toBe('SUCCEEDED');
    expect(updated?.finished_at).toBeTruthy();
  });

  it('uses pod container termination time for finished_at when available', async () => {
    const job = createTestJob();
    const run = repo.createRun(job.id, '{}', false);
    repo.updateRun(run.id, { state: 'RUNNING', driver_pod: 'driver-abc' });

    const podTime = '2026-12-10T19:06:24.000Z';
    const tracker = new RunTracker(baseConfig, repo, {
      getPodStatus: vi.fn().mockResolvedValue({ phase: 'Succeeded', finishedAt: podTime }),
    });

    await tracker.poll();

    const updated = repo.getRun(run.id);
    expect(updated?.state).toBe('SUCCEEDED');
    expect(updated?.finished_at).toBe(podTime);
  });

  it('transitions run to FAILED on pod failure', async () => {
    const job = createTestJob();
    const run = repo.createRun(job.id, '{}', false);
    repo.updateRun(run.id, { state: 'RUNNING', driver_pod: 'driver-abc' });

    const tracker = new RunTracker(baseConfig, repo, {
      getPodPhase: vi.fn().mockResolvedValue('Failed'),
    });

    await tracker.poll();

    const updated = repo.getRun(run.id);
    expect(updated?.state).toBe('FAILED');
    expect(updated?.finished_at).toBeTruthy();
  });

  it('skips runs without driver pod', async () => {
    const job = createTestJob();
    repo.createRun(job.id, '{}', false);

    const mockGetPodPhase = vi.fn();
    const tracker = new RunTracker(baseConfig, repo, {
      getPodPhase: mockGetPodPhase,
    });

    await tracker.poll();

    expect(mockGetPodPhase).not.toHaveBeenCalled();
  });

  it('does not transition when state unchanged', async () => {
    const job = createTestJob();
    const run = repo.createRun(job.id, '{}', false);
    repo.updateRun(run.id, { state: 'RUNNING', driver_pod: 'driver-abc' });

    const tracker = new RunTracker(baseConfig, repo, {
      getPodPhase: vi.fn().mockResolvedValue('Running'),
    });

    await tracker.poll();

    const updated = repo.getRun(run.id);
    expect(updated?.state).toBe('RUNNING');
    expect(updated?.finished_at).toBeNull();
  });

  it('fires state change listener', async () => {
    const job = createTestJob();
    const run = repo.createRun(job.id, '{}', false);
    repo.updateRun(run.id, { state: 'PENDING', driver_pod: 'driver-abc' });

    const tracker = new RunTracker(baseConfig, repo, {
      getPodPhase: vi.fn().mockResolvedValue('Succeeded'),
    });

    const states: string[] = [];
    tracker.onStateChange(run.id, (s) => states.push(s));

    await tracker.poll();

    expect(states).toEqual(['SUCCEEDED']);
  });

  it('unsubscribe stops listener', async () => {
    const job = createTestJob();
    const run = repo.createRun(job.id, '{}', false);
    repo.updateRun(run.id, { state: 'PENDING', driver_pod: 'driver-abc' });

    let callCount = 0;
    const tracker = new RunTracker(baseConfig, repo, {
      getPodPhase: vi.fn()
        .mockResolvedValueOnce('Running')
        .mockResolvedValueOnce('Succeeded'),
    });

    const unsub = tracker.onStateChange(run.id, () => { callCount++; });
    await tracker.poll();
    unsub();
    await tracker.poll();

    expect(callCount).toBe(1);
  });

  it('tolerates getPodPhase errors', async () => {
    const job = createTestJob();
    const run = repo.createRun(job.id, '{}', false);
    repo.updateRun(run.id, { state: 'RUNNING', driver_pod: 'driver-abc' });

    const tracker = new RunTracker(baseConfig, repo, {
      getPodPhase: vi.fn().mockRejectedValue(new Error('network error')),
    });

    await tracker.poll();

    const updated = repo.getRun(run.id);
    expect(updated?.state).toBe('RUNNING');
  });
});
