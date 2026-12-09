CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  namespace TEXT NOT NULL DEFAULT 'default',
  image TEXT NOT NULL,
  main_class TEXT,
  main_application_file TEXT NOT NULL,
  service_account TEXT NOT NULL DEFAULT 'spark',
  spark_version TEXT NOT NULL DEFAULT '3.x',
  job_type TEXT NOT NULL DEFAULT 'jvm',
  config TEXT NOT NULL DEFAULT '{}',  -- JSON: Record<string, string>
  args TEXT NOT NULL DEFAULT '[]',    -- JSON: string[] — application arguments
  template_id TEXT REFERENCES templates(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES jobs(id),
  state TEXT NOT NULL DEFAULT 'SUBMITTING',
  driver_pod TEXT,
  submitted_config TEXT NOT NULL DEFAULT '{}',  -- the exact config submitted
  override_errors INTEGER NOT NULL DEFAULT 0,    -- whether user overrode error findings
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at TEXT,
  logs TEXT,  -- last N lines stored on completion
  error TEXT
);

CREATE TABLE IF NOT EXISTS templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  spec TEXT NOT NULL DEFAULT '{}',  -- JSON: job spec with {{param}} placeholders
  parameters TEXT NOT NULL DEFAULT '[]',  -- JSON: Array<{name, default?, required?}>
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES jobs(id),
  cron TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  concurrency_policy TEXT NOT NULL DEFAULT 'forbid',  -- allow, forbid, replace
  enabled INTEGER NOT NULL DEFAULT 1,
  last_run_at TEXT,
  next_run_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_runs_job ON runs(job_id);
CREATE INDEX IF NOT EXISTS idx_runs_state ON runs(state);
CREATE INDEX IF NOT EXISTS idx_schedules_enabled ON schedules(enabled, next_run_at);
