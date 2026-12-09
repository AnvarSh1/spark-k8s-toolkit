import { api, type Job, type Schedule } from '../api.js';

export async function renderSchedules(container: HTMLElement) {
  container.innerHTML = `
    <div class="page-header">
      <h2>Schedules</h2>
      <button id="new-schedule-btn" class="btn btn-primary">New Schedule</button>
    </div>
    <div id="schedules-content">Loading...</div>
    <div id="schedule-form-wrap" hidden></div>
  `;

  container.querySelector('#new-schedule-btn')!.addEventListener('click', () => {
    showScheduleForm(container);
  });

  await loadSchedules(container);
}

async function loadSchedules(container: HTMLElement) {
  const wrap = container.querySelector('#schedules-content')!;
  try {
    const schedules = await api.listSchedules();

    if (schedules.length === 0) {
      wrap.innerHTML = '<p class="empty">No schedules yet. Create one to run jobs on a cron.</p>';
      return;
    }

    const jobs = await api.listJobs();
    const jobMap = new Map(jobs.map(j => [j.id, j]));

    wrap.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Job</th>
            <th>Cron</th>
            <th>Timezone</th>
            <th>Concurrency</th>
            <th>Enabled</th>
            <th>Last Run</th>
            <th>Next Run</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${schedules.map(s => {
            const job = jobMap.get(s.job_id);
            return `
              <tr>
                <td><strong>${esc(job?.name || s.job_id)}</strong></td>
                <td class="mono">${esc(s.cron)}</td>
                <td>${esc(s.timezone)}</td>
                <td>${esc(s.concurrency_policy)}</td>
                <td>
                  <button class="btn btn-small toggle-btn" data-id="${s.id}" data-enabled="${s.enabled}">
                    ${s.enabled ? 'On' : 'Off'}
                  </button>
                </td>
                <td>${s.last_run_at ? formatDate(s.last_run_at) : '-'}</td>
                <td>${s.next_run_at ? formatDate(s.next_run_at) : '-'}</td>
                <td>
                  <button class="btn btn-small btn-danger delete-btn" data-id="${s.id}">Delete</button>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;

    wrap.querySelectorAll('.toggle-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id')!;
        const enabled = btn.getAttribute('data-enabled') === '1';
        await api.updateSchedule(id, { enabled: !enabled });
        loadSchedules(container);
      });
    });

    wrap.querySelectorAll('.delete-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id')!;
        await api.deleteSchedule(id);
        loadSchedules(container);
      });
    });
  } catch (err) {
    wrap.innerHTML = `<p class="error">Failed to load schedules: ${err}</p>`;
  }
}

async function showScheduleForm(container: HTMLElement) {
  const wrap = container.querySelector('#schedule-form-wrap') as HTMLElement;
  wrap.hidden = false;

  let jobs: Job[] = [];
  try {
    jobs = await api.listJobs();
  } catch { /* empty */ }

  if (jobs.length === 0) {
    wrap.innerHTML = '<div class="detail-card" style="margin-top: 20px"><p class="empty">Create a job first before scheduling it.</p></div>';
    return;
  }

  wrap.innerHTML = `
    <div class="detail-card" style="margin-top: 20px">
      <h3>New Schedule</h3>
      <form id="schedule-form">
        <div class="form-grid">
          <label>
            <span>Job</span>
            <select id="s-job" required>
              ${jobs.map(j => `<option value="${j.id}">${esc(j.name)}</option>`).join('')}
            </select>
          </label>
          <label>
            <span>Cron Expression</span>
            <input type="text" id="s-cron" required placeholder="0 */2 * * *" title="Standard 5-field cron">
          </label>
          <label>
            <span>Timezone</span>
            <input type="text" id="s-tz" value="UTC">
          </label>
          <label>
            <span>Concurrency Policy</span>
            <select id="s-concurrency">
              <option value="forbid" selected>Forbid (skip if running)</option>
              <option value="allow">Allow (run in parallel)</option>
              <option value="replace">Replace (kill and restart)</option>
            </select>
          </label>
        </div>
        <div class="cron-help">
          <small>Examples: <code>0 * * * *</code> (hourly), <code>0 0 * * *</code> (daily midnight), <code>*/15 * * * *</code> (every 15 min)</small>
        </div>
        <div class="form-actions">
          <button type="button" class="btn cancel-btn">Cancel</button>
          <button type="submit" class="btn btn-primary">Create Schedule</button>
        </div>
        <div id="s-error" class="error" hidden></div>
      </form>
    </div>
  `;

  wrap.querySelector('.cancel-btn')!.addEventListener('click', () => { wrap.hidden = true; });

  wrap.querySelector('#schedule-form')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = wrap.querySelector('#s-error') as HTMLElement;
    errorEl.hidden = true;

    const jobId = (wrap.querySelector('#s-job') as HTMLSelectElement).value;
    const cron = (wrap.querySelector('#s-cron') as HTMLInputElement).value.trim();
    const timezone = (wrap.querySelector('#s-tz') as HTMLInputElement).value.trim();
    const concurrencyPolicy = (wrap.querySelector('#s-concurrency') as HTMLSelectElement).value;

    try {
      await api.createSchedule({ jobId, cron, timezone, concurrencyPolicy });
      wrap.hidden = true;
      loadSchedules(container);
    } catch (err) {
      errorEl.hidden = false;
      errorEl.textContent = `Failed: ${err}`;
    }
  });
}

function formatDate(iso: string): string {
  try { return new Date(iso + 'Z').toLocaleString(); }
  catch { return iso; }
}

function esc(s: string): string {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}
