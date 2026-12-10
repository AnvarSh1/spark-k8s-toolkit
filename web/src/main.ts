import { calculate, calculateCost, detectJobTypeFromConfig, lintConfig, parseSparkConfig, PRESETS } from '@tuyere/shared';
import type { AllocationMode, CalculatorInput, CostInput, DynamicAllocationConfig, JobType, SparkVersion } from '@tuyere/shared';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function populatePresets(provider?: string) {
  const select = $<HTMLSelectElement>('preset');
  const currentValue = select.value;
  const filtered = provider
    ? Object.values(PRESETS).filter(p => p.provider === provider)
    : Object.values(PRESETS);

  while (select.children.length > 1) select.removeChild(select.lastChild!);

  const categories = new Map<string, typeof PRESETS[string][]>();
  for (const p of filtered) {
    if (!categories.has(p.category)) categories.set(p.category, []);
    categories.get(p.category)!.push(p);
  }
  for (const [cat, presets] of categories) {
    const group = document.createElement('optgroup');
    group.label = cat;
    for (const p of presets) {
      const opt = document.createElement('option');
      opt.value = p.name;
      opt.textContent = `${p.name} (${p.vcpu} vCPU / ${(p.memoryMib / 1024).toFixed(0)} GiB)`;
      group.appendChild(opt);
    }
    select.appendChild(group);
  }

  if (filtered.some(p => p.name === currentValue)) {
    select.value = currentValue;
  } else {
    select.value = '';
  }
}

function readInputs(): CalculatorInput {
  const sparkVersion = $<HTMLSelectElement>('spark-version').value as SparkVersion;
  const jobType = $<HTMLSelectElement>('job-type').value as JobType;
  const allocationMode = $<HTMLSelectElement>('allocation-mode').value as AllocationMode;

  const overheadMibVal = $<HTMLInputElement>('overhead-mib').value;
  const overheadFactorVal = $<HTMLInputElement>('overhead-factor').value;

  let dynamicConfig: DynamicAllocationConfig | undefined;
  let executorCount: number | undefined;

  if (allocationMode === 'static') {
    executorCount = parseInt($<HTMLInputElement>('executor-count').value) || undefined;
  } else {
    dynamicConfig = {
      minExecutors: parseInt($<HTMLInputElement>('min-executors').value) || 1,
      initialExecutors: parseInt($<HTMLInputElement>('initial-executors').value) || 2,
      maxExecutors: parseInt($<HTMLInputElement>('max-executors').value) || 20,
    };
  }

  return {
    node: {
      vcpu: parseFloat($<HTMLInputElement>('node-vcpu').value) || 8,
      memoryMib: parseInt($<HTMLInputElement>('node-memory').value) || 32768,
      allocatableCpu: parseFloat($<HTMLInputElement>('alloc-cpu').value) || undefined,
      allocatableMemoryMib: parseInt($<HTMLInputElement>('alloc-memory').value) || undefined,
    },
    executor: {
      cores: parseInt($<HTMLInputElement>('exec-cores').value) || 4,
      memoryMib: parseInt($<HTMLInputElement>('exec-memory').value) || 8192,
      memoryOverheadMib: overheadMibVal ? parseInt(overheadMibVal) : undefined,
      overheadFactor: overheadFactorVal ? parseFloat(overheadFactorVal) : undefined,
      offHeapMib: parseInt($<HTMLInputElement>('off-heap').value) || 0,
      pysparkMemoryMib: parseInt($<HTMLInputElement>('pyspark-mem').value) || 0,
    },
    sparkVersion,
    jobType,
    allocationMode,
    executorCount,
    dynamicConfig,
  };
}

function readCostInput(): CostInput | undefined {
  const priceVal = $<HTMLInputElement>('node-price').value;
  if (!priceVal) return undefined;
  const nodePricePerHour = parseFloat(priceVal);
  if (isNaN(nodePricePerHour) || nodePricePerHour <= 0) return undefined;

  const spotVal = $<HTMLInputElement>('spot-price').value;
  const spotPricePerHour = spotVal ? parseFloat(spotVal) : undefined;

  const runtimeHours = parseFloat($<HTMLInputElement>('runtime-hours').value) || 1;

  return {
    nodePricePerHour,
    spotPricePerHour: spotPricePerHour && !isNaN(spotPricePerHour) ? spotPricePerHour : undefined,
    runtimeHours,
  };
}

function renderResults(inp: CalculatorInput) {
  const result = calculate(inp);

  // Deprecation banner
  const banner = $('deprecation-banner');
  banner.style.display = inp.sparkVersion === '2.4' ? 'block' : 'none';

  // Results grid
  const grid = $('results-grid');
  const items: { value: string; label: string }[] = [
    { value: `${result.overheadMib}`, label: 'Overhead (MiB)' },
    { value: `${result.podMemoryMib}`, label: 'Pod Memory (MiB)' },
    { value: `${result.executorsPerNode}`, label: 'Executors / Node' },
    { value: result.wastedCpu.toFixed(2), label: 'Wasted CPU / Node' },
    { value: `${result.wastedMemoryMib}`, label: 'Wasted Mem (MiB)' },
  ];
  if (result.nodesNeeded !== null) {
    items.push({ value: `${result.nodesNeeded}`, label: 'Nodes Needed' });
  }
  if (result.nodesAtPeak !== null) {
    items.push({ value: `${result.nodesAtPeak}`, label: 'Nodes at Peak' });
  }
  grid.innerHTML = items.map(i => `
    <div class="result-item">
      <div class="value">${i.value}</div>
      <div class="label">${i.label}</div>
    </div>
  `).join('');

  // Explanation
  const list = $('explanation-list');
  list.innerHTML = Object.values(result.explanation)
    .map(e => `<li>${escapeHtml(e)}</li>`)
    .join('');

  // Warnings
  const warningsCard = $('warnings-card');
  const warningsList = $('warnings-list');
  if (result.warnings.length > 0) {
    warningsCard.style.display = 'block';
    warningsList.innerHTML = result.warnings.map(w => {
      const icon = w.severity === 'error' ? '✖' : w.severity === 'warning' ? '⚠' : 'ℹ';
      const docsLink = w.docsUrl
        ? `<a class="docs-link" href="${escapeHtml(w.docsUrl)}" target="_blank" rel="noopener">Docs${w.propertyName ? ` (${escapeHtml(w.propertyName)})` : ''}</a>`
        : '';
      return `<div class="warning-item ${w.severity}">
        <span class="icon">${icon}</span>
        <div class="content">${escapeHtml(w.message)}${docsLink}</div>
      </div>`;
    }).join('');
  } else {
    warningsCard.style.display = 'none';
  }

  // Recommendation
  const recCard = $('recommendation-card');
  const recText = $('recommendation-text');
  if (result.recommendation) {
    recCard.style.display = 'block';
    recText.textContent = result.recommendation.explanation;
  } else {
    recCard.style.display = 'none';
  }

  // Snippets
  $('config-snippet').textContent = result.configSnippet;
  $('yaml-snippet').textContent = result.yamlSnippet;

  // Cost
  const costCard = $('cost-card');
  const costGrid = $('cost-grid');
  const costInput = readCostInput();
  if (costInput && result.executorsPerNode > 0) {
    const nodeCount = result.nodesNeeded ?? result.nodesAtPeak ?? 1;
    const cost = calculateCost(result, costInput, nodeCount);

    const costItems: { value: string; label: string }[] = [
      { value: `$${cost.totalCost.toFixed(2)}`, label: 'Total Cost (On-Demand)' },
      { value: `$${cost.costPerExecutorHour.toFixed(4)}`, label: 'Cost / Executor-Hour' },
      { value: cost.totalNodeHours.toFixed(1), label: 'Total Node-Hours' },
    ];
    if (cost.spotCost !== undefined && cost.spotSavingsPct !== undefined) {
      costItems.push({ value: `$${cost.spotCost.toFixed(2)}`, label: 'Spot Cost' });
      costItems.push({ value: `${cost.spotSavingsPct.toFixed(1)}%`, label: 'Spot Savings' });
    }
    if (cost.recommendedTotalCost !== undefined && cost.recommendedSavingsPct !== undefined) {
      costItems.push({ value: `$${cost.recommendedTotalCost.toFixed(2)}`, label: 'Cost w/ Recommendation' });
    }

    costCard.style.display = 'block';
    costGrid.innerHTML = costItems.map(i => `
      <div class="result-item">
        <div class="value">${i.value}</div>
        <div class="label">${i.label}</div>
      </div>
    `).join('');
  } else {
    costCard.style.display = 'none';
  }
}

function escapeHtml(s: string): string {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

function syncUrl(inp: CalculatorInput) {
  const params = new URLSearchParams();
  params.set('cp', $<HTMLSelectElement>('provider').value);
  params.set('v', inp.sparkVersion);
  params.set('jt', inp.jobType);
  params.set('am', inp.allocationMode);
  params.set('nv', String(inp.node.vcpu));
  params.set('nm', String(inp.node.memoryMib));
  if (inp.node.allocatableCpu !== undefined) params.set('ac', String(inp.node.allocatableCpu));
  if (inp.node.allocatableMemoryMib !== undefined) params.set('amem', String(inp.node.allocatableMemoryMib));
  params.set('ec', String(inp.executor.cores));
  params.set('em', String(inp.executor.memoryMib));
  if (inp.executor.memoryOverheadMib !== undefined) params.set('oh', String(inp.executor.memoryOverheadMib));
  if (inp.executor.overheadFactor !== undefined) params.set('of', String(inp.executor.overheadFactor));
  if (inp.executor.offHeapMib) params.set('offh', String(inp.executor.offHeapMib));
  if (inp.executor.pysparkMemoryMib) params.set('pym', String(inp.executor.pysparkMemoryMib));
  if (inp.executorCount !== undefined) params.set('cnt', String(inp.executorCount));
  if (inp.dynamicConfig) {
    params.set('dmin', String(inp.dynamicConfig.minExecutors));
    params.set('dinit', String(inp.dynamicConfig.initialExecutors));
    params.set('dmax', String(inp.dynamicConfig.maxExecutors));
  }
  const nodePrice = $<HTMLInputElement>('node-price').value;
  if (nodePrice) params.set('np', nodePrice);
  const spotPrice = $<HTMLInputElement>('spot-price').value;
  if (spotPrice) params.set('sp', spotPrice);
  const runtimeHours = $<HTMLInputElement>('runtime-hours').value;
  if (runtimeHours && runtimeHours !== '1') params.set('rh', runtimeHours);
  history.replaceState(null, '', '?' + params.toString());
}

function loadFromUrl() {
  const params = new URLSearchParams(window.location.search);
  if (params.size === 0) return;

  const setVal = (id: string, key: string) => {
    const v = params.get(key);
    if (v !== null) ($<HTMLInputElement>(id)).value = v;
  };
  const setSelect = (id: string, key: string) => {
    const v = params.get(key);
    if (v !== null) ($<HTMLSelectElement>(id)).value = v;
  };

  setSelect('provider', 'cp');
  setSelect('spark-version', 'v');
  setSelect('job-type', 'jt');
  setSelect('allocation-mode', 'am');
  setVal('node-vcpu', 'nv');
  setVal('node-memory', 'nm');
  setVal('alloc-cpu', 'ac');
  setVal('alloc-memory', 'amem');
  setVal('exec-cores', 'ec');
  setVal('exec-memory', 'em');
  setVal('overhead-mib', 'oh');
  setVal('overhead-factor', 'of');
  setVal('off-heap', 'offh');
  setVal('pyspark-mem', 'pym');
  setVal('executor-count', 'cnt');
  setVal('min-executors', 'dmin');
  setVal('initial-executors', 'dinit');
  setVal('max-executors', 'dmax');
  setVal('node-price', 'np');
  setVal('spot-price', 'sp');
  setVal('runtime-hours', 'rh');
}

function handlePresetChange() {
  const name = $<HTMLSelectElement>('preset').value;
  if (!name) return;
  const p = PRESETS[name];
  if (!p) return;
  $<HTMLInputElement>('node-vcpu').value = String(p.vcpu);
  $<HTMLInputElement>('node-memory').value = String(p.memoryMib);
  $<HTMLInputElement>('alloc-cpu').value = String(p.allocatableCpuMillicores / 1000);
  $<HTMLInputElement>('alloc-memory').value = String(p.allocatableMemoryMib);
}

function handleAllocationModeChange() {
  const mode = $<HTMLSelectElement>('allocation-mode').value;
  const staticEl = document.querySelector('.static-fields') as HTMLElement;
  const dynamicEl = document.querySelector('.dynamic-fields') as HTMLElement;
  if (mode === 'dynamic') {
    staticEl.classList.add('hidden');
    dynamicEl.classList.add('visible');
  } else {
    staticEl.classList.remove('hidden');
    dynamicEl.classList.remove('visible');
  }
}

function update() {
  const inp = readInputs();
  renderResults(inp);
  syncUrl(inp);
}

function setupCopyButtons() {
  document.querySelectorAll('.copy-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = (btn as HTMLElement).dataset.target!;
      const text = $(target).textContent || '';
      navigator.clipboard.writeText(text).then(() => {
        const original = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = original; }, 1500);
      });
    });
  });
}

function handleProviderChange() {
  const provider = $<HTMLSelectElement>('provider').value;
  populatePresets(provider);
}

// Initialize
loadFromUrl();
handleProviderChange();
handleAllocationModeChange();
update();

// Live updates on any input change
document.querySelectorAll('input, select').forEach(el => {
  el.addEventListener('input', () => {
    if (el.id === 'provider') handleProviderChange();
    if (el.id === 'preset') handlePresetChange();
    if (el.id === 'allocation-mode') handleAllocationModeChange();
    update();
  });
  el.addEventListener('change', () => {
    if (el.id === 'provider') handleProviderChange();
    if (el.id === 'preset') handlePresetChange();
    if (el.id === 'allocation-mode') handleAllocationModeChange();
    update();
  });
});

setupCopyButtons();

function runLint() {
  const text = $<HTMLTextAreaElement>('lint-input').value.trim();
  const resultsEl = $('lint-results');
  if (!text) {
    resultsEl.innerHTML = '';
    return;
  }
  const config = parseSparkConfig(text);
  if (Object.keys(config).length === 0) {
    resultsEl.innerHTML = '<p style="color:var(--text-secondary)">No spark.* properties found. Paste key=value or key value lines.</p>';
    return;
  }

  const detectedType = detectJobTypeFromConfig(text);
  if (detectedType) {
    $<HTMLSelectElement>('lint-job-type').value = detectedType;
  }

  const sparkVersion = $<HTMLSelectElement>('lint-version').value;
  const jobType = $<HTMLSelectElement>('lint-job-type').value;
  const showTips = $<HTMLInputElement>('lint-show-tips').checked;

  const allFindings = lintConfig(config, sparkVersion, jobType);
  const findings = showTips ? allFindings : allFindings.filter(f => f.severity !== 'info');
  const infoCount = allFindings.filter(f => f.severity === 'info').length;

  if (allFindings.length === 0 || (findings.length === 0 && infoCount > 0)) {
    const tipNote = infoCount > 0 && !showTips ? ` (${infoCount} tip${infoCount > 1 ? 's' : ''} hidden)` : '';
    resultsEl.innerHTML = `<div style="padding:0.75rem;background:var(--rec-bg);color:var(--rec-text);border-radius:8px;font-weight:600">No issues found — config looks good.${tipNote}</div>`;
    return;
  }

  resultsEl.innerHTML = findings.map(f => {
    const icon = f.severity === 'error' ? '✖' : f.severity === 'warning' ? '⚠' : 'ℹ';
    const bg = f.severity === 'error' ? 'var(--warning-bg)' : f.severity === 'warning' ? 'var(--warning-bg)' : 'var(--info-bg)';
    const docsLink = f.docsUrl
      ? ` <a class="docs-link" href="${escapeHtml(f.docsUrl)}" target="_blank" rel="noopener">${escapeHtml(f.propertyName)}</a>`
      : '';
    return `<div class="warning-item ${f.severity}" style="background:${bg};margin-bottom:0.5rem">
      <span class="icon">${icon}</span>
      <div class="content"><strong><a href="https://docs.tuyerelab.dev/rules/${encodeURIComponent(f.rule)}" target="_blank" rel="noopener">${escapeHtml(f.rule)}</a></strong>: ${escapeHtml(f.message)}${docsLink}</div>
    </div>`;
  }).join('');
}

$('lint-btn').addEventListener('click', runLint);
$('lint-show-tips').addEventListener('change', runLint);
$('lint-version').addEventListener('change', runLint);
$('lint-job-type').addEventListener('change', runLint);
