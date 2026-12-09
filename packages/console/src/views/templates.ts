import { api, type Template } from '../api.js';

export async function renderTemplates(container: HTMLElement) {
  container.innerHTML = `
    <div class="page-header">
      <h2>Templates</h2>
      <button id="new-template-btn" class="btn btn-primary">New Template</button>
    </div>
    <div id="templates-content">Loading...</div>
    <div id="template-form-wrap" hidden></div>
  `;

  container.querySelector('#new-template-btn')!.addEventListener('click', () => {
    showTemplateForm(container);
  });

  await loadTemplates(container);
}

async function loadTemplates(container: HTMLElement) {
  const wrap = container.querySelector('#templates-content')!;
  try {
    const templates = await api.listTemplates();
    if (templates.length === 0) {
      wrap.innerHTML = '<p class="empty">No templates yet. Create one to define reusable job specs.</p>';
      return;
    }

    wrap.innerHTML = `
      <div class="template-grid">
        ${templates.map(t => {
          const params = safeParseArray(t.parameters);
          return `
            <div class="detail-card template-card" data-id="${t.id}">
              <div class="template-header">
                <h3>${esc(t.name)}</h3>
                <div class="btn-group">
                  <button class="btn btn-small use-btn" data-id="${t.id}">Use</button>
                  <button class="btn btn-small btn-danger delete-btn" data-id="${t.id}">Delete</button>
                </div>
              </div>
              ${t.description ? `<p class="template-desc">${esc(t.description)}</p>` : ''}
              ${params.length > 0 ? `<div class="template-params">Parameters: ${params.map((p: any) => `<code>${esc(p.name)}${p.required ? '*' : ''}</code>`).join(', ')}</div>` : ''}
              <pre class="config-block template-spec">${esc(t.spec)}</pre>
            </div>
          `;
        }).join('')}
      </div>
    `;

    wrap.querySelectorAll('.delete-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-id')!;
        try {
          await api.deleteTemplate(id);
          loadTemplates(container);
        } catch (err) {
          showMessage(container, `Delete failed: ${err}`, 'error');
        }
      });
    });

    wrap.querySelectorAll('.use-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-id')!;
        const template = templates.find(t => t.id === id);
        if (template) useTemplate(container, template);
      });
    });
  } catch (err) {
    wrap.innerHTML = `<p class="error">Failed to load templates: ${err}</p>`;
  }
}

function showTemplateForm(container: HTMLElement, existing?: Template) {
  const wrap = container.querySelector('#template-form-wrap') as HTMLElement;
  wrap.hidden = false;

  wrap.innerHTML = `
    <div class="detail-card" style="margin-top: 20px">
      <h3>${existing ? 'Edit' : 'New'} Template</h3>
      <form id="template-form">
        <div class="form-grid">
          <label>
            <span>Name</span>
            <input type="text" id="t-name" required value="${esc(existing?.name || '')}">
          </label>
          <label>
            <span>Description</span>
            <input type="text" id="t-desc" value="${esc(existing?.description || '')}">
          </label>
        </div>
        <label class="full-width" style="margin-top: 12px">
          <span>Spec (JSON job definition, use {{param}} for placeholders)</span>
          <textarea id="t-spec" rows="10" required>${esc(existing?.spec || '{\n  "name": "{{job-name}}",\n  "namespace": "default",\n  "image": "{{image}}",\n  "mainApplicationFile": "{{app-file}}",\n  "serviceAccount": "spark",\n  "config": {}\n}')}</textarea>
        </label>
        <label class="full-width" style="margin-top: 12px">
          <span>Parameters (JSON array: [{name, default?, required?}])</span>
          <textarea id="t-params" rows="4">${esc(existing?.parameters || '[\n  {"name": "job-name", "required": true},\n  {"name": "image", "default": "spark:3.5.0"},\n  {"name": "app-file", "required": true}\n]')}</textarea>
        </label>
        <div class="form-actions">
          <button type="button" class="btn cancel-btn">Cancel</button>
          <button type="submit" class="btn btn-primary">${existing ? 'Update' : 'Create'}</button>
        </div>
        <div id="t-error" class="error" hidden></div>
      </form>
    </div>
  `;

  wrap.querySelector('.cancel-btn')!.addEventListener('click', () => { wrap.hidden = true; });

  wrap.querySelector('#template-form')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = wrap.querySelector('#t-error') as HTMLElement;
    errorEl.hidden = true;

    const name = (wrap.querySelector('#t-name') as HTMLInputElement).value.trim();
    const description = (wrap.querySelector('#t-desc') as HTMLInputElement).value.trim();
    const spec = (wrap.querySelector('#t-spec') as HTMLTextAreaElement).value.trim();
    const parameters = (wrap.querySelector('#t-params') as HTMLTextAreaElement).value.trim();

    try {
      JSON.parse(spec);
      JSON.parse(parameters);
    } catch {
      errorEl.hidden = false;
      errorEl.textContent = 'Spec and parameters must be valid JSON.';
      return;
    }

    try {
      if (existing) {
        await api.updateTemplate(existing.id, { name, description, spec, parameters });
      } else {
        await api.createTemplate({ name, description, spec, parameters });
      }
      wrap.hidden = true;
      loadTemplates(container);
    } catch (err) {
      errorEl.hidden = false;
      errorEl.textContent = `Failed: ${err}`;
    }
  });
}

function useTemplate(container: HTMLElement, template: Template) {
  const params = safeParseArray(template.parameters);
  if (params.length === 0) {
    createJobFromTemplate(container, template, {});
    return;
  }

  const wrap = container.querySelector('#template-form-wrap') as HTMLElement;
  wrap.hidden = false;
  wrap.innerHTML = `
    <div class="detail-card" style="margin-top: 20px">
      <h3>Create Job from "${esc(template.name)}"</h3>
      <form id="use-template-form">
        <div class="form-grid">
          ${params.map((p: any) => `
            <label>
              <span>${esc(p.name)}${p.required ? ' *' : ''}</span>
              <input type="text" name="${esc(p.name)}" value="${esc(p.default || '')}" ${p.required ? 'required' : ''}>
            </label>
          `).join('')}
        </div>
        <div class="form-actions">
          <button type="button" class="btn cancel-btn">Cancel</button>
          <button type="submit" class="btn btn-primary">Create Job</button>
        </div>
        <div id="use-error" class="error" hidden></div>
      </form>
    </div>
  `;

  wrap.querySelector('.cancel-btn')!.addEventListener('click', () => { wrap.hidden = true; });

  wrap.querySelector('#use-template-form')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const values: Record<string, string> = {};
    const inputs = wrap.querySelectorAll('input[name]') as NodeListOf<HTMLInputElement>;
    inputs.forEach(inp => { values[inp.name] = inp.value; });
    await createJobFromTemplate(container, template, values);
  });
}

async function createJobFromTemplate(container: HTMLElement, template: Template, values: Record<string, string>) {
  let specStr = template.spec;
  for (const [key, val] of Object.entries(values)) {
    specStr = specStr.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), val);
  }

  try {
    const spec = JSON.parse(specStr);
    const job = await api.createJob(spec);
    window.location.hash = `/jobs/${job.id}`;
  } catch (err) {
    showMessage(container, `Failed to create job: ${err}`, 'error');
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

function safeParseArray(json: string): any[] {
  try { const a = JSON.parse(json); return Array.isArray(a) ? a : []; }
  catch { return []; }
}

function esc(s: string): string {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}
