import { randomUUID } from 'node:crypto';
import type { Db } from './database.js';

export interface JobRow {
  id: string;
  name: string;
  namespace: string;
  image: string;
  main_class: string | null;
  main_application_file: string;
  service_account: string;
  spark_version: string;
  job_type: string;
  config: string;
  args: string;
  template_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface RunRow {
  id: string;
  job_id: string;
  state: string;
  driver_pod: string | null;
  submitted_config: string;
  override_errors: number;
  started_at: string;
  finished_at: string | null;
  logs: string | null;
  error: string | null;
}

export interface TemplateRow {
  id: string;
  name: string;
  description: string;
  spec: string;
  parameters: string;
  created_at: string;
  updated_at: string;
}

export interface ScheduleRow {
  id: string;
  job_id: string;
  cron: string;
  timezone: string;
  concurrency_policy: string;
  enabled: number;
  last_run_at: string | null;
  next_run_at: string | null;
  created_at: string;
  updated_at: string;
}

export class Repo {
  constructor(private db: Db) {}

  // --- Jobs ---

  createJob(job: Omit<JobRow, 'id' | 'created_at' | 'updated_at'>): JobRow {
    const id = randomUUID();
    this.db.prepare(`
      INSERT INTO jobs (id, name, namespace, image, main_class, main_application_file,
        service_account, spark_version, job_type, config, args, template_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, job.name, job.namespace, job.image, job.main_class,
      job.main_application_file, job.service_account, job.spark_version,
      job.job_type, job.config, job.args, job.template_id);
    return this.getJob(id)!;
  }

  getJob(id: string): JobRow | undefined {
    return this.db.prepare('SELECT * FROM jobs WHERE id = ?').get(id) as JobRow | undefined;
  }

  listJobs(): JobRow[] {
    return this.db.prepare('SELECT * FROM jobs ORDER BY updated_at DESC').all() as JobRow[];
  }

  updateJob(id: string, fields: Partial<Pick<JobRow, 'name' | 'namespace' | 'image' | 'main_class' | 'main_application_file' | 'service_account' | 'spark_version' | 'job_type' | 'config' | 'args'>>): JobRow | undefined {
    const sets: string[] = [];
    const vals: unknown[] = [];
    for (const [k, v] of Object.entries(fields)) {
      if (v !== undefined) {
        sets.push(`${k} = ?`);
        vals.push(v);
      }
    }
    if (sets.length === 0) return this.getJob(id);
    sets.push("updated_at = datetime('now')");
    vals.push(id);
    this.db.prepare(`UPDATE jobs SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
    return this.getJob(id);
  }

  // --- Runs ---

  createRun(jobId: string, submittedConfig: string, overrideErrors: boolean): RunRow {
    const id = randomUUID();
    this.db.prepare(`
      INSERT INTO runs (id, job_id, submitted_config, override_errors)
      VALUES (?, ?, ?, ?)
    `).run(id, jobId, submittedConfig, overrideErrors ? 1 : 0);
    return this.getRun(id)!;
  }

  getRun(id: string): RunRow | undefined {
    return this.db.prepare('SELECT * FROM runs WHERE id = ?').get(id) as RunRow | undefined;
  }

  listRunsForJob(jobId: string): RunRow[] {
    return this.db.prepare('SELECT * FROM runs WHERE job_id = ? ORDER BY started_at DESC').all(jobId) as RunRow[];
  }

  updateRun(id: string, fields: Partial<Pick<RunRow, 'state' | 'driver_pod' | 'finished_at' | 'logs' | 'error'>>): void {
    const sets: string[] = [];
    const vals: unknown[] = [];
    for (const [k, v] of Object.entries(fields)) {
      if (v !== undefined) {
        sets.push(`${k} = ?`);
        vals.push(v);
      }
    }
    if (sets.length === 0) return;
    vals.push(id);
    this.db.prepare(`UPDATE runs SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
  }

  getActiveRuns(): RunRow[] {
    return this.db.prepare(
      "SELECT * FROM runs WHERE state IN ('SUBMITTING', 'PENDING', 'RUNNING')"
    ).all() as RunRow[];
  }

  // --- Templates ---

  createTemplate(t: Omit<TemplateRow, 'id' | 'created_at' | 'updated_at'>): TemplateRow {
    const id = randomUUID();
    this.db.prepare(`
      INSERT INTO templates (id, name, description, spec, parameters)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, t.name, t.description, t.spec, t.parameters);
    return this.getTemplate(id)!;
  }

  getTemplate(id: string): TemplateRow | undefined {
    return this.db.prepare('SELECT * FROM templates WHERE id = ?').get(id) as TemplateRow | undefined;
  }

  listTemplates(): TemplateRow[] {
    return this.db.prepare('SELECT * FROM templates ORDER BY name').all() as TemplateRow[];
  }

  updateTemplate(id: string, fields: Partial<Pick<TemplateRow, 'name' | 'description' | 'spec' | 'parameters'>>): TemplateRow | undefined {
    const sets: string[] = [];
    const vals: unknown[] = [];
    for (const [k, v] of Object.entries(fields)) {
      if (v !== undefined) {
        sets.push(`${k} = ?`);
        vals.push(v);
      }
    }
    if (sets.length === 0) return this.getTemplate(id);
    sets.push("updated_at = datetime('now')");
    vals.push(id);
    this.db.prepare(`UPDATE templates SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
    return this.getTemplate(id);
  }

  deleteTemplate(id: string): boolean {
    return this.db.prepare('DELETE FROM templates WHERE id = ?').run(id).changes > 0;
  }

  // --- Schedules ---

  createSchedule(s: Omit<ScheduleRow, 'id' | 'created_at' | 'updated_at' | 'last_run_at'>): ScheduleRow {
    const id = randomUUID();
    this.db.prepare(`
      INSERT INTO schedules (id, job_id, cron, timezone, concurrency_policy, enabled, next_run_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, s.job_id, s.cron, s.timezone, s.concurrency_policy, s.enabled, s.next_run_at);
    return this.getSchedule(id)!;
  }

  getSchedule(id: string): ScheduleRow | undefined {
    return this.db.prepare('SELECT * FROM schedules WHERE id = ?').get(id) as ScheduleRow | undefined;
  }

  listSchedules(): ScheduleRow[] {
    return this.db.prepare('SELECT * FROM schedules ORDER BY created_at DESC').all() as ScheduleRow[];
  }

  updateSchedule(id: string, fields: Partial<Pick<ScheduleRow, 'cron' | 'timezone' | 'concurrency_policy' | 'enabled' | 'last_run_at' | 'next_run_at'>>): ScheduleRow | undefined {
    const sets: string[] = [];
    const vals: unknown[] = [];
    for (const [k, v] of Object.entries(fields)) {
      if (v !== undefined) {
        sets.push(`${k} = ?`);
        vals.push(v);
      }
    }
    if (sets.length === 0) return this.getSchedule(id);
    sets.push("updated_at = datetime('now')");
    vals.push(id);
    this.db.prepare(`UPDATE schedules SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
    return this.getSchedule(id);
  }

  deleteSchedule(id: string): boolean {
    return this.db.prepare('DELETE FROM schedules WHERE id = ?').run(id).changes > 0;
  }

  getDueSchedules(now: string): ScheduleRow[] {
    return this.db.prepare(
      'SELECT * FROM schedules WHERE enabled = 1 AND next_run_at <= ?'
    ).all(now) as ScheduleRow[];
  }
}
