const BASE = '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export interface Job {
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
  created_at: string;
  updated_at: string;
}

export interface Run {
  id: string;
  job_id: string;
  state: string;
  driver_pod: string | null;
  submitted_config: string;
  override_errors: number;
  started_at: string;
  finished_at: string | null;
  error: string | null;
}

export interface LintFinding {
  rule: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  propertyName: string;
  docsUrl: string;
  fix?: { property: string; value: string; reason: string; heuristic: boolean };
}

export interface ValidateResult {
  findings: LintFinding[];
  summary: { errors: number; warnings: number; infos: number; fixable: number };
  sparkVersion: string;
  jobType: string;
  fixedConfig?: Record<string, string>;
  appliedRules?: string[];
}

export interface SubmitResult {
  runId: string;
  driverPod?: string;
  error?: string;
}

export const api = {
  listJobs: () => request<Job[]>('/jobs'),
  getJob: (id: string) => request<Job>(`/jobs/${id}`),
  createJob: (body: Record<string, unknown>) => request<Job>('/jobs', { method: 'POST', body: JSON.stringify(body) }),
  submitJob: (id: string) => request<SubmitResult>(`/jobs/${id}/submit`, { method: 'POST' }),
  listRuns: (jobId: string) => request<Run[]>(`/jobs/${jobId}/runs`),
  killRun: (id: string) => request<unknown>(`/runs/${id}/kill`, { method: 'POST' }),
  getRunStatus: (id: string) => request<{ id: string; state: string; driverPod: string | null; error: string | null }>(`/runs/${id}/status`),
  validate: (body: { config: Record<string, string>; sparkVersion?: string; jobType?: string; applyFixes?: boolean | string[] }) =>
    request<ValidateResult>('/validate', { method: 'POST', body: JSON.stringify(body) }),
  health: () => request<{ status: string; name: string; version: string }>('/health'),
  listTemplates: () => request<Template[]>('/templates'),
  createTemplate: (body: Record<string, unknown>) => request<Template>('/templates', { method: 'POST', body: JSON.stringify(body) }),
  updateTemplate: (id: string, body: Record<string, unknown>) => request<Template>(`/templates/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteTemplate: (id: string) => request<{ deleted: boolean }>(`/templates/${id}`, { method: 'DELETE' }),
  listSchedules: () => request<Schedule[]>('/schedules'),
  createSchedule: (body: Record<string, unknown>) => request<Schedule>('/schedules', { method: 'POST', body: JSON.stringify(body) }),
  updateSchedule: (id: string, body: Record<string, unknown>) => request<Schedule>(`/schedules/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteSchedule: (id: string) => request<{ deleted: boolean }>(`/schedules/${id}`, { method: 'DELETE' }),
};

export interface Template {
  id: string;
  name: string;
  description: string;
  spec: string;
  parameters: string;
  created_at: string;
  updated_at: string;
}

export interface Schedule {
  id: string;
  job_id: string;
  cron: string;
  timezone: string;
  concurrency_policy: string;
  enabled: number;
  last_run_at: string | null;
  next_run_at: string | null;
  created_at: string;
}
