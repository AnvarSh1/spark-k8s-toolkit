import { api } from '../api.js';
import { navigate } from '../router.js';

export function renderJobCreate(container: HTMLElement) {
  container.innerHTML = `
    <div class="page-header">
      <h2>New Job</h2>
      <button id="back-btn" class="btn">Back</button>
    </div>

    <form id="job-form" class="form-card">
      <div class="form-grid">
        <label>
          <span>Job Name</span>
          <input type="text" id="f-name" required placeholder="my-spark-job" pattern="[a-z0-9][a-z0-9._-]*">
        </label>
        <label>
          <span>Namespace</span>
          <input type="text" id="f-namespace" value="default" required>
        </label>
        <label>
          <span>Container Image</span>
          <input type="text" id="f-image" required placeholder="spark:3.5.0">
        </label>
        <label>
          <span>Main Class (JVM only)</span>
          <input type="text" id="f-class" placeholder="org.example.Main">
        </label>
        <label class="full-width">
          <span>Application File</span>
          <input type="text" id="f-app-file" required placeholder="local:///opt/spark/app.jar">
        </label>
        <label>
          <span>Service Account</span>
          <input type="text" id="f-sa" value="spark">
        </label>
        <label>
          <span>Linter Rules</span>
          <select id="f-version">
            <option value="3.x" selected>Spark 3.x rules</option>
            <option value="4.x">Spark 4.x rules</option>
            <option value="2.4">Spark 2.4 rules</option>
          </select>
        </label>
        <label>
          <span>Job Type</span>
          <select id="f-job-type">
            <option value="jvm" selected>JVM (Scala/Java)</option>
            <option value="pyspark">PySpark</option>
            <option value="r">R</option>
          </select>
        </label>
      </div>

      <label class="full-width">
        <span>Spark Config (one per line: key=value)</span>
        <textarea id="f-config" rows="8" placeholder="spark.executor.cores=4&#10;spark.executor.memory=8g&#10;spark.executor.instances=10"></textarea>
      </label>

      <label class="full-width">
        <span>Application Arguments (one per line)</span>
        <textarea id="f-args" rows="3" placeholder="100&#10;--output&#10;/tmp/results"></textarea>
      </label>

      <div id="form-validate-output" hidden></div>

      <div class="form-actions">
        <button type="button" id="validate-btn" class="btn btn-secondary">Validate</button>
        <button type="submit" class="btn btn-primary">Create Job</button>
      </div>

      <div id="form-error" class="error" hidden></div>
    </form>
  `;

  container.querySelector('#back-btn')!.addEventListener('click', () => navigate('/'));
  container.querySelector('#validate-btn')!.addEventListener('click', () => validateForm(container));

  const imageInput = container.querySelector('#f-image') as HTMLInputElement;
  const versionSelect = container.querySelector('#f-version') as HTMLSelectElement;
  imageInput.addEventListener('change', () => {
    const detected = detectRuleSet(imageInput.value);
    if (detected) versionSelect.value = detected;
  });

  container.querySelector('#job-form')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    await createJob(container);
  });
}

function parseConfigText(text: string): Record<string, string> {
  const config: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0) {
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim();
      if (key.startsWith('spark.')) config[key] = val;
    }
  }
  return config;
}

function getFormValues(container: HTMLElement) {
  const val = (id: string) => (container.querySelector(`#${id}`) as HTMLInputElement).value.trim();
  return {
    name: val('f-name'),
    namespace: val('f-namespace'),
    image: val('f-image'),
    mainClass: val('f-class') || undefined,
    mainApplicationFile: val('f-app-file'),
    serviceAccount: val('f-sa'),
    sparkVersion: val('f-version'),
    jobType: val('f-job-type'),
    configText: (container.querySelector('#f-config') as HTMLTextAreaElement).value,
    argsText: (container.querySelector('#f-args') as HTMLTextAreaElement).value,
  };
}

async function validateForm(container: HTMLElement) {
  const output = container.querySelector('#form-validate-output') as HTMLElement;
  const values = getFormValues(container);
  const config = parseConfigText(values.configText);

  output.hidden = false;
  output.innerHTML = '<p>Validating...</p>';

  try {
    const result = await api.validate({
      config,
      sparkVersion: values.sparkVersion,
      jobType: values.jobType,
    });

    if (result.findings.length === 0) {
      output.innerHTML = '<div class="validate-clean">No issues found.</div>';
      return;
    }

    output.innerHTML = `
      <div class="validate-results">
        <p class="validate-summary">
          ${result.summary.errors} ${result.summary.errors === 1 ? 'error' : 'errors'}, ${result.summary.warnings} ${result.summary.warnings === 1 ? 'warning' : 'warnings'}, ${result.summary.infos} info
        </p>
        <ul class="findings-list compact">
          ${result.findings.map(f => `
            <li class="finding finding-${f.severity}">
              <span class="finding-severity">${f.severity}</span>
              ${esc(f.message)}
              ${f.fix ? `<button class="btn btn-small apply-fix" data-prop="${esc(f.fix.property)}" data-val="${esc(f.fix.value)}">Apply fix</button>` : ''}
            </li>
          `).join('')}
        </ul>
      </div>
    `;

    output.querySelectorAll('.apply-fix').forEach(btn => {
      btn.addEventListener('click', () => {
        const prop = btn.getAttribute('data-prop')!;
        const val = btn.getAttribute('data-val')!;
        const textarea = container.querySelector('#f-config') as HTMLTextAreaElement;
        const lines = textarea.value.split('\n');
        const idx = lines.findIndex(l => l.trim().startsWith(prop + '='));
        if (idx >= 0) {
          lines[idx] = `${prop}=${val}`;
        } else {
          lines.push(`${prop}=${val}`);
        }
        textarea.value = lines.join('\n');
        (btn as HTMLButtonElement).disabled = true;
        btn.textContent = 'Applied';
      });
    });
  } catch (err) {
    output.innerHTML = `<p class="error">Validation failed: ${err}</p>`;
  }
}

async function createJob(container: HTMLElement) {
  const errorEl = container.querySelector('#form-error') as HTMLElement;
  errorEl.hidden = true;

  const values = getFormValues(container);
  const config = parseConfigText(values.configText);

  try {
    const args = values.argsText
      .split('\n')
      .map(l => l.trim())
      .filter(l => l.length > 0);

    const job = await api.createJob({
      name: values.name,
      namespace: values.namespace,
      image: values.image,
      mainClass: values.mainClass,
      mainApplicationFile: values.mainApplicationFile,
      serviceAccount: values.serviceAccount,
      config,
      args,
    });
    navigate(`/jobs/${job.id}`);
  } catch (err) {
    errorEl.hidden = false;
    errorEl.textContent = `Failed to create job: ${err}`;
  }
}

function detectRuleSet(image: string): string | null {
  const tag = image.split(':').pop() || '';
  const match = tag.match(/^(\d+)\./);
  if (!match) return null;
  const major = parseInt(match[1], 10);
  if (major === 4) return '4.x';
  if (major === 3) return '3.x';
  if (major === 2) return '2.4';
  return null;
}

function esc(s: string): string {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}
