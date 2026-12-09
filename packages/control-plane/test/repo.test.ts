import { describe, it, expect, beforeEach } from 'vitest';
import { createDb } from '../src/db/database.js';
import { Repo } from '../src/db/repo.js';
import type { Db } from '../src/db/database.js';

let db: Db;
let repo: Repo;

beforeEach(() => {
  db = createDb(':memory:');
  repo = new Repo(db);
});

describe('Jobs', () => {
  const baseJob = {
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
  };

  it('creates and retrieves job', () => {
    const job = repo.createJob(baseJob);
    expect(job.id).toBeTruthy();
    expect(job.name).toBe('test-job');

    const fetched = repo.getJob(job.id);
    expect(fetched?.id).toBe(job.id);
  });

  it('lists jobs', () => {
    repo.createJob(baseJob);
    repo.createJob({ ...baseJob, name: 'job-2' });
    expect(repo.listJobs()).toHaveLength(2);
  });

  it('updates job', () => {
    const job = repo.createJob(baseJob);
    const updated = repo.updateJob(job.id, { name: 'renamed' });
    expect(updated?.name).toBe('renamed');
  });
});

describe('Runs', () => {
  it('creates run and tracks state', () => {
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

    const run = repo.createRun(job.id, '{}', false);
    expect(run.state).toBe('SUBMITTING');
    expect(run.override_errors).toBe(0);

    repo.updateRun(run.id, { state: 'RUNNING', driver_pod: 'driver-abc' });
    const updated = repo.getRun(run.id);
    expect(updated?.state).toBe('RUNNING');
    expect(updated?.driver_pod).toBe('driver-abc');
  });

  it('lists runs for job', () => {
    const job = repo.createJob({
      name: 'test-job', namespace: 'default', image: 'spark:3.5.0',
      main_class: null, main_application_file: 'local:///opt/app.jar',
      service_account: 'spark', spark_version: '3.x', job_type: 'jvm',
      config: '{}', args: '[]', template_id: null,
    });

    repo.createRun(job.id, '{}', false);
    repo.createRun(job.id, '{}', true);
    expect(repo.listRunsForJob(job.id)).toHaveLength(2);
  });

  it('gets active runs', () => {
    const job = repo.createJob({
      name: 'test-job', namespace: 'default', image: 'spark:3.5.0',
      main_class: null, main_application_file: 'local:///opt/app.jar',
      service_account: 'spark', spark_version: '3.x', job_type: 'jvm',
      config: '{}', args: '[]', template_id: null,
    });

    const run1 = repo.createRun(job.id, '{}', false);
    const run2 = repo.createRun(job.id, '{}', false);
    repo.updateRun(run2.id, { state: 'SUCCEEDED', finished_at: new Date().toISOString() });

    const active = repo.getActiveRuns();
    expect(active).toHaveLength(1);
    expect(active[0].id).toBe(run1.id);
  });
});

describe('Templates', () => {
  it('CRUD operations', () => {
    const t = repo.createTemplate({
      name: 'pi-calc',
      description: 'SparkPi example',
      spec: '{"image":"spark:3.5.0"}',
      parameters: '[]',
    });
    expect(t.name).toBe('pi-calc');

    const updated = repo.updateTemplate(t.id, { description: 'Updated' });
    expect(updated?.description).toBe('Updated');

    expect(repo.listTemplates()).toHaveLength(1);

    expect(repo.deleteTemplate(t.id)).toBe(true);
    expect(repo.listTemplates()).toHaveLength(0);
  });
});

describe('Schedules', () => {
  it('CRUD operations', () => {
    const job = repo.createJob({
      name: 'test-job', namespace: 'default', image: 'spark:3.5.0',
      main_class: null, main_application_file: 'local:///opt/app.jar',
      service_account: 'spark', spark_version: '3.x', job_type: 'jvm',
      config: '{}', args: '[]', template_id: null,
    });

    const s = repo.createSchedule({
      job_id: job.id,
      cron: '0 * * * *',
      timezone: 'UTC',
      concurrency_policy: 'forbid',
      enabled: 1,
      next_run_at: '2026-12-08T01:00:00Z',
    });
    expect(s.cron).toBe('0 * * * *');

    const updated = repo.updateSchedule(s.id, { enabled: 0 });
    expect(updated?.enabled).toBe(0);

    expect(repo.listSchedules()).toHaveLength(1);

    expect(repo.deleteSchedule(s.id)).toBe(true);
    expect(repo.listSchedules()).toHaveLength(0);
  });

  it('gets due schedules', () => {
    const job = repo.createJob({
      name: 'test-job', namespace: 'default', image: 'spark:3.5.0',
      main_class: null, main_application_file: 'local:///opt/app.jar',
      service_account: 'spark', spark_version: '3.x', job_type: 'jvm',
      config: '{}', args: '[]', template_id: null,
    });

    repo.createSchedule({
      job_id: job.id, cron: '0 * * * *', timezone: 'UTC',
      concurrency_policy: 'forbid', enabled: 1,
      next_run_at: '2026-12-08T00:00:00Z',
    });
    repo.createSchedule({
      job_id: job.id, cron: '0 * * * *', timezone: 'UTC',
      concurrency_policy: 'forbid', enabled: 1,
      next_run_at: '2026-12-09T00:00:00Z',
    });

    const due = repo.getDueSchedules('2026-12-08T01:00:00Z');
    expect(due).toHaveLength(1);
  });
});
