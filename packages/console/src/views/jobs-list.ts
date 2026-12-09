import { api, type Job } from '../api.js';
import { navigate } from '../router.js';

export async function renderJobsList(container: HTMLElement) {
  container.innerHTML = `
    <div class="page-header">
      <h2>Jobs</h2>
      <button id="new-job-btn" class="btn btn-primary">New Job</button>
    </div>
    <div id="jobs-table-wrap">Loading...</div>
  `;

  container.querySelector('#new-job-btn')!.addEventListener('click', () => navigate('/jobs/new'));

  try {
    const jobs = await api.listJobs();
    renderTable(container.querySelector('#jobs-table-wrap')!, jobs);
  } catch (err) {
    container.querySelector('#jobs-table-wrap')!.innerHTML = `<p class="error">Failed to load jobs: ${err}</p>`;
  }
}

function renderTable(wrap: Element, jobs: Job[]) {
  if (jobs.length === 0) {
    wrap.innerHTML = '<p class="empty">No jobs yet. Create one to get started.</p>';
    return;
  }

  wrap.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>Namespace</th>
          <th>Image</th>
          <th>Type</th>
          <th>Created</th>
        </tr>
      </thead>
      <tbody>
        ${jobs.map(j => `
          <tr class="clickable-row" data-id="${j.id}">
            <td><strong>${esc(j.name)}</strong></td>
            <td>${esc(j.namespace)}</td>
            <td class="mono">${esc(j.image)}</td>
            <td>${esc(j.job_type)}</td>
            <td>${formatDate(j.created_at)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;

  wrap.querySelectorAll('.clickable-row').forEach(row => {
    row.addEventListener('click', () => {
      navigate(`/jobs/${row.getAttribute('data-id')}`);
    });
  });
}

function formatDate(iso: string): string {
  try {
    return new Date(iso + 'Z').toLocaleString();
  } catch {
    return iso;
  }
}

function esc(s: string): string {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}
