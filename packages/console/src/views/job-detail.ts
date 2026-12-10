import { api, type Job, type Run } from '../api.js';
import { navigate } from '../router.js';
import { LogViewer } from './log-viewer.js';

let activeLogViewer: LogViewer | null = null;

export async function renderJobDetail(container: HTMLElement, jobId: string) {
  container.innerHTML = '<p>Loading...</p>';

  let job: Job;
  try {
    job = await api.getJob(jobId);
  } catch {
    container.innerHTML = '<p class="error">Job not found.</p>';
    return;
  }

  const config: Record<string, string> = JSON.parse(job.config);
  const configLines = Object.entries(config).map(([k, v]) => `${esc(k)} = ${esc(v)}`).join('\n');

  container.innerHTML = `
    <div class="page-header">
      <h2>${esc(job.name)}</h2>
      <div class="btn-group">
        <button id="validate-btn" class="btn btn-secondary">Validate</button>
        <button id="submit-btn" class="btn btn-primary">Submit</button>
        <button id="back-btn" class="btn">Back</button>
      </div>
    </div>

    <div class="detail-grid">
      <div class="detail-card">
        <h3>Configuration</h3>
        <dl>
          <dt>Namespace</dt><dd>${esc(job.namespace)}</dd>
          <dt>Image</dt><dd class="mono">${esc(job.image)}</dd>
          <dt>Main Class</dt><dd class="mono">${esc(job.main_class || '(none)')}</dd>
          <dt>Application File</dt><dd class="mono">${esc(job.main_application_file)}</dd>
          <dt>Service Account</dt><dd>${esc(job.service_account)}</dd>
          <dt>Linter Rules</dt><dd>Spark ${esc(job.spark_version)} rules</dd>
          <dt>Job Type</dt><dd>${esc(job.job_type)}</dd>
        </dl>
        ${configLines ? `<h4>Spark Config</h4><pre class="config-block">${configLines}</pre>` : ''}
      </div>

      <div class="detail-card">
        <h3>Runs</h3>
        <div id="runs-list">Loading...</div>
      </div>
    </div>

    <div id="log-section" hidden>
      <div class="detail-card" style="margin-top: 20px">
        <h3>Logs</h3>
        <div id="log-viewer-mount"></div>
      </div>
    </div>

    <div id="validate-output" hidden></div>
  `;

  container.querySelector('#back-btn')!.addEventListener('click', () => navigate('/'));
  container.querySelector('#submit-btn')!.addEventListener('click', () => submitJob(container, job));
  container.querySelector('#validate-btn')!.addEventListener('click', () => validateJob(container, job));

  loadRuns(container, jobId);
}

async function loadRuns(container: HTMLElement, jobId: string) {
  const wrap = container.querySelector('#runs-list')!;
  try {
    const runs = await api.listRuns(jobId);
    if (runs.length === 0) {
      wrap.innerHTML = '<p class="empty">No runs yet.</p>';
      return;
    }
    wrap.innerHTML = `
      <table>
        <thead><tr><th>State</th><th>Driver Pod</th><th>Started</th><th>Finished</th><th>Actions</th></tr></thead>
        <tbody>
          ${runs.map(r => `
            <tr>
              <td><span class="state-badge state-${r.state.toLowerCase()}">${r.state}</span></td>
              <td class="mono">${esc(r.driver_pod || '-')}</td>
              <td>${formatDateCell(r.started_at)}</td>
              <td>${r.finished_at ? formatDateCell(r.finished_at) : '-'}</td>
              <td class="run-actions">
                <button class="btn btn-small logs-btn" data-run="${r.id}" data-state="${r.state}" ${r.driver_pod ? '' : 'disabled'}>Logs</button>
                ${isRunning(r) ? `<a href="/api/runs/${r.id}/spark-ui" target="_blank" rel="noopener" class="btn btn-small">Spark UI</a>` : ''}
                ${canKill(r) ? `<button class="btn btn-small btn-danger kill-btn" data-run="${r.id}">Kill</button>` : ''}
                ${r.error ? `<span class="error-hint" title="${esc(r.error)}">error</span>` : ''}
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    wrap.querySelectorAll('.kill-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const runId = btn.getAttribute('data-run')!;
        try {
          await api.killRun(runId);
          loadRuns(container, jobId);
        } catch (err) {
          alert(`Kill failed: ${err}`);
        }
      });
    });

    wrap.querySelectorAll('.logs-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const runId = btn.getAttribute('data-run')!;
        const state = btn.getAttribute('data-state')!;
        openLogs(container, runId, state);
      });
    });
  } catch (err) {
    wrap.innerHTML = `<p class="error">Failed to load runs: ${err}</p>`;
  }
}

async function submitJob(container: HTMLElement, job: Job) {
  const btn = container.querySelector('#submit-btn') as HTMLButtonElement;
  btn.disabled = true;
  btn.textContent = 'Submitting...';

  try {
    const result = await api.submitJob(job.id);
    if (result.error) {
      showMessage(container, `Submit failed: ${result.error}`, 'error');
    } else {
      showMessage(container, `Run started: ${result.driverPod || result.runId}`, 'success');
      loadRuns(container, job.id);

      if (result.runId) pollRunState(container, job.id, result.runId);
    }
  } catch (err) {
    showMessage(container, `Submit failed: ${err}`, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Submit';
  }
}

function pollRunState(container: HTMLElement, jobId: string, runId: string) {
  const source = new EventSource(`/api/runs/${runId}/events`);
  source.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (['SUCCEEDED', 'FAILED', 'KILLED'].includes(data.state)) {
      source.close();
      loadRuns(container, jobId);
    }
  };
  source.onerror = () => source.close();
}

async function validateJob(container: HTMLElement, job: Job) {
  const output = container.querySelector('#validate-output')! as HTMLElement;
  output.hidden = false;
  output.innerHTML = '<p>Validating...</p>';

  try {
    const config: Record<string, string> = JSON.parse(job.config);
    const result = await api.validate({
      config,
      sparkVersion: job.spark_version,
      jobType: job.job_type,
    });

    if (result.findings.length === 0) {
      output.innerHTML = '<div class="validate-clean">No issues found.</div>';
      return;
    }

    output.innerHTML = `
      <div class="validate-results">
        <h3>Validation Results</h3>
        <p class="validate-summary">
          ${result.summary.errors} ${result.summary.errors === 1 ? 'error' : 'errors'}, ${result.summary.warnings} ${result.summary.warnings === 1 ? 'warning' : 'warnings'}, ${result.summary.infos} info
          ${result.summary.fixable > 0 ? ` &middot; ${result.summary.fixable} auto-fixable` : ''}
        </p>
        <ul class="findings-list">
          ${result.findings.map(f => `
            <li class="finding finding-${f.severity}">
              <span class="finding-severity">${f.severity}</span>
              <a href="https://docs.tuyerelab.dev/rules/${encodeURIComponent(f.rule)}" target="_blank" rel="noopener" class="finding-rule">${esc(f.rule)}</a>
              <span class="finding-message">${esc(f.message)}</span>
              ${f.fix ? `<span class="finding-fix">Fix: set <code>${esc(f.fix.property)}</code> to <code>${esc(f.fix.value)}</code>${f.fix.heuristic ? ' (heuristic)' : ''}</span>` : ''}
              <a href="${esc(f.docsUrl)}" target="_blank" rel="noopener" class="finding-docs">spark docs</a>
            </li>
          `).join('')}
        </ul>
      </div>
    `;
  } catch (err) {
    output.innerHTML = `<p class="error">Validation failed: ${err}</p>`;
  }
}

function showMessage(container: HTMLElement, message: string, type: 'success' | 'error') {
  const existing = container.querySelector('.flash-message');
  if (existing) existing.remove();

  const el = document.createElement('div');
  el.className = `flash-message flash-${type}`;
  el.textContent = message;
  container.prepend(el);
  setTimeout(() => el.remove(), 5000);
}

function openLogs(container: HTMLElement, runId: string, state: string) {
  const section = container.querySelector('#log-section') as HTMLElement;
  const mount = container.querySelector('#log-viewer-mount') as HTMLElement;

  if (activeLogViewer) {
    activeLogViewer.disconnect();
  }

  section.hidden = false;
  activeLogViewer = new LogViewer(mount);
  activeLogViewer.render();

  if (['PENDING', 'RUNNING'].includes(state)) {
    activeLogViewer.connect(runId);
  } else {
    api.getRunStatus(runId).then(status => {
      if (status.error) {
        activeLogViewer!.loadStatic(status.error);
      } else {
        activeLogViewer!.loadStatic('(no stored logs)');
      }
    }).catch(() => {
      activeLogViewer!.loadStatic('(failed to load logs)');
    });
  }

  section.scrollIntoView({ behavior: 'smooth' });
}

function isRunning(r: Run): boolean {
  return r.state === 'RUNNING';
}

function canKill(r: Run): boolean {
  return ['SUBMITTING', 'PENDING', 'RUNNING'].includes(r.state);
}

function parseDate(iso: string): Date {
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(iso)) {
    return new Date(iso + 'Z');
  }
  return new Date(iso);
}

function formatDate(iso: string): string {
  const d = parseDate(iso);
  if (isNaN(d.getTime())) return '-';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatDateCell(iso: string): string {
  const d = parseDate(iso);
  if (isNaN(d.getTime())) return '-';
  const display = formatDate(iso);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return `<span title="${tz}">${display}</span>`;
}

function esc(s: string): string {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}
