import { route, start } from './router.js';
import { renderJobsList } from './views/jobs-list.js';
import { renderJobDetail } from './views/job-detail.js';
import { renderJobCreate } from './views/job-create.js';
import { renderTemplates } from './views/templates.js';
import { renderSchedules } from './views/schedules.js';

const app = document.getElementById('app')!;

route('/', () => renderJobsList(app));
route('/jobs/new', () => renderJobCreate(app));
route('/jobs/:id', (params) => renderJobDetail(app, params.id));
route('/templates', () => renderTemplates(app));
route('/schedules', () => renderSchedules(app));

updateNav();
window.addEventListener('hashchange', updateNav);
start();

function updateNav() {
  const hash = window.location.hash.slice(1) || '/';
  document.querySelectorAll('.nav-link').forEach(link => {
    const href = link.getAttribute('href')!;
    link.classList.toggle('active', hash === href.slice(1) || (href === '#/' && hash === '/'));
  });
}
