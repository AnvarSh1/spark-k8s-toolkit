import { route, start } from './router.js';
import { renderJobsList } from './views/jobs-list.js';
import { renderJobDetail } from './views/job-detail.js';
import { renderJobCreate } from './views/job-create.js';

const app = document.getElementById('app')!;

route('/', () => renderJobsList(app));
route('/jobs/new', () => renderJobCreate(app));
route('/jobs/:id', (params) => renderJobDetail(app, params.id));

start();
