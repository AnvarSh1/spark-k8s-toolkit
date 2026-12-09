const BASE = '/api';

let authenticated = false;

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  // CSRF header on non-GET requests when using cookie auth
  if (options?.method && options.method !== 'GET') {
    headers['X-Tuyere'] = '1';
  }

  const res = await fetch(`${BASE}${path}`, {
    credentials: 'same-origin',
    headers,
    ...options,
  });

  if (res.status === 401) {
    authenticated = false;
    promptForToken();
    throw new Error('Authentication required');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function login(token: string): Promise<boolean> {
  const res = await fetch(`${BASE}/login`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  if (res.ok) {
    authenticated = true;
    return true;
  }
  return false;
}

export async function logout(): Promise<void> {
  await fetch(`${BASE}/logout`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'X-Tuyere': '1' },
  });
  authenticated = false;
  window.location.reload();
}

export function isAuthenticated(): boolean {
  return authenticated;
}

function promptForToken(): void {
  const existing = document.getElementById('tuyere-auth-dialog');
  if (existing) return;

  const dialog = document.createElement('div');
  dialog.id = 'tuyere-auth-dialog';
  dialog.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:9999';
  dialog.innerHTML = `
    <div style="background:var(--bg-card,#1e1e2e);padding:24px;border-radius:12px;max-width:400px;width:90%">
      <h3 style="margin:0 0 8px">Authentication Required</h3>
      <p style="font-size:13px;color:var(--fg-muted,#888);margin:0 0 16px">Enter the control plane token to continue.</p>
      <input id="tuyere-token-input" type="password" placeholder="Bearer token"
        style="width:100%;padding:8px 12px;border-radius:6px;border:1px solid var(--border,#333);background:var(--bg,#111);color:var(--fg,#eee);font-size:14px;box-sizing:border-box">
      <div id="tuyere-login-error" style="color:#e55;font-size:13px;margin-top:8px" hidden></div>
      <div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end">
        <button id="tuyere-token-cancel" class="btn" style="background:transparent">Cancel</button>
        <button id="tuyere-token-submit" class="btn btn-primary">Connect</button>
      </div>
    </div>`;
  document.body.appendChild(dialog);

  const input = document.getElementById('tuyere-token-input') as HTMLInputElement;
  input.focus();

  const submit = async () => {
    const val = input.value.trim();
    if (!val) return;
    const ok = await login(val);
    if (ok) {
      dialog.remove();
      window.location.reload();
    } else {
      const err = document.getElementById('tuyere-login-error')!;
      err.hidden = false;
      err.textContent = 'Invalid token.';
    }
  };

  document.getElementById('tuyere-token-submit')!.addEventListener('click', submit);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  document.getElementById('tuyere-token-cancel')!.addEventListener('click', () => dialog.remove());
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
