export interface LintFinding {
  rule: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  propertyName: string;
  docsUrl: string;
}

function getInt(config: Record<string, string>, key: string): number | undefined {
  const val = config[key];
  if (val === undefined) return undefined;
  const n = parseInt(val.trim().toLowerCase().replace(/[mg]$/, ''));
  return isNaN(n) ? undefined : n;
}

function getMemoryMib(config: Record<string, string>, key: string): number | undefined {
  const val = config[key];
  if (val === undefined) return undefined;
  const s = val.trim().toLowerCase();
  if (s.endsWith('g')) return Math.round(parseFloat(s.slice(0, -1)) * 1024);
  if (s.endsWith('m')) return parseInt(s.slice(0, -1));
  if (s.endsWith('k')) return Math.round(parseFloat(s.slice(0, -1)) / 1024);
  const n = parseInt(s);
  return isNaN(n) ? undefined : n;
}

function getBool(config: Record<string, string>, key: string): boolean | undefined {
  const val = config[key];
  if (val === undefined) return undefined;
  return val.trim().toLowerCase() === 'true';
}

function isPowerOf2(n: number): boolean {
  return n > 0 && (n & (n - 1)) === 0;
}

const DOCS_BASE = 'https://archive.apache.org/dist/spark/docs/3.5.0';
const K8S_DOCS = `${DOCS_BASE}/running-on-kubernetes.html#spark-properties`;
const CONFIG_DOCS = `${DOCS_BASE}/configuration.html#application-properties`;

export function lintConfig(config: Record<string, string>): LintFinding[] {
  const findings: LintFinding[] = [];

  const executorCores = getInt(config, 'spark.executor.cores');
  const executorMemory = getMemoryMib(config, 'spark.executor.memory');
  const overhead = getMemoryMib(config, 'spark.executor.memoryOverhead');
  const offHeapEnabled = getBool(config, 'spark.memory.offHeap.enabled');
  const offHeapSize = getMemoryMib(config, 'spark.memory.offHeap.size');
  const dynamicEnabled = getBool(config, 'spark.dynamicAllocation.enabled');
  const shuffleService = getBool(config, 'spark.shuffle.service.enabled');
  const shuffleTracking = getBool(config, 'spark.dynamicAllocation.shuffleTracking.enabled');
  const decommission = getBool(config, 'spark.decommission.enabled');
  const executorInstances = getInt(config, 'spark.executor.instances');
  const driverMemory = getMemoryMib(config, 'spark.driver.memory');
  const pysparkMemory = getMemoryMib(config, 'spark.executor.pyspark.memory');
  const requestCores = config['spark.kubernetes.executor.request.cores'];

  if (executorCores !== undefined && executorCores > 5) {
    findings.push({
      rule: 'cores-too-high',
      severity: 'warning',
      message: `Executor cores set to ${executorCores}. Values above 5 increase GC pressure and reduce parallelism. Consider 4-5 cores per executor.`,
      propertyName: 'spark.executor.cores',
      docsUrl: K8S_DOCS,
    });
  }

  if (executorMemory !== undefined) {
    const gib = executorMemory / 1024;
    if (!isPowerOf2(executorMemory) && !isPowerOf2(Math.floor(gib)) && gib !== Math.floor(gib)) {
      findings.push({
        rule: 'memory-not-aligned',
        severity: 'info',
        message: `Executor memory (${executorMemory} MiB) is not a common power-of-2 size. Consider 4096m, 8192m, 16384m etc. for better node packing.`,
        propertyName: 'spark.executor.memory',
        docsUrl: K8S_DOCS,
      });
    }
  }

  if (executorMemory !== undefined && overhead !== undefined) {
    const ratio = overhead / executorMemory;
    if (ratio < 0.10) {
      findings.push({
        rule: 'overhead-too-low',
        severity: 'warning',
        message: `Memory overhead (${overhead} MiB) is ${Math.round(ratio * 100)}% of executor memory. Below 10% risks OOMKilled pods. Spark default is max(384 MiB, 10%).`,
        propertyName: 'spark.executor.memoryOverhead',
        docsUrl: K8S_DOCS,
      });
    }
    if (ratio > 0.50) {
      findings.push({
        rule: 'overhead-too-high',
        severity: 'warning',
        message: `Memory overhead (${overhead} MiB) is ${Math.round(ratio * 100)}% of executor memory. Above 50% is likely wasteful unless using heavy off-heap or PySpark UDFs.`,
        propertyName: 'spark.executor.memoryOverhead',
        docsUrl: K8S_DOCS,
      });
    }
  }

  if (dynamicEnabled === true) {
    const hasShuffle = shuffleService === true || shuffleTracking === true;
    if (!hasShuffle) {
      findings.push({
        rule: 'dynamic-no-shuffle',
        severity: 'error',
        message: 'Dynamic allocation enabled without shuffle service or shuffle tracking. Executors with shuffle data will be killed, causing recomputation. Enable spark.dynamicAllocation.shuffleTracking.enabled (Spark 3.x+).',
        propertyName: 'spark.dynamicAllocation.shuffleTracking.enabled',
        docsUrl: K8S_DOCS,
      });
    }
  }

  if (dynamicEnabled === true && decommission !== true) {
    findings.push({
      rule: 'no-decommission',
      severity: 'info',
      message: 'Consider enabling spark.decommission.enabled for graceful executor shutdown on Kubernetes. Prevents data loss during scale-down.',
      propertyName: 'spark.decommission.enabled',
      docsUrl: K8S_DOCS,
    });
  }

  if (executorInstances !== undefined && executorInstances === 1 && dynamicEnabled !== true) {
    findings.push({
      rule: 'single-executor',
      severity: 'warning',
      message: 'Only 1 executor instance configured. This is often a mistake — parallelism will be limited to spark.executor.cores.',
      propertyName: 'spark.executor.instances',
      docsUrl: CONFIG_DOCS,
    });
  }

  if (driverMemory === undefined && !('spark.driver.memory' in config)) {
    findings.push({
      rule: 'no-driver-memory',
      severity: 'info',
      message: 'Driver memory not set, defaults to 1g. Set explicitly for predictable behavior, especially with large collect() or broadcast joins.',
      propertyName: 'spark.driver.memory',
      docsUrl: CONFIG_DOCS,
    });
  }

  if (pysparkMemory !== undefined && overhead === undefined) {
    findings.push({
      rule: 'pyspark-no-overhead',
      severity: 'warning',
      message: 'PySpark memory set but no explicit memoryOverhead. Python workers use off-heap memory — consider setting overhead to 40% (overhead factor 0.4) to avoid OOMKilled.',
      propertyName: 'spark.executor.memoryOverhead',
      docsUrl: K8S_DOCS,
    });
  }

  if (offHeapEnabled === true && (offHeapSize === undefined || offHeapSize === 0)) {
    findings.push({
      rule: 'offheap-no-size',
      severity: 'error',
      message: 'Off-heap memory enabled but spark.memory.offHeap.size is not set or zero. Spark will fail to allocate off-heap memory.',
      propertyName: 'spark.memory.offHeap.size',
      docsUrl: CONFIG_DOCS,
    });
  }

  if (requestCores === undefined && executorCores !== undefined) {
    findings.push({
      rule: 'no-request-cores',
      severity: 'info',
      message: 'spark.kubernetes.executor.request.cores not set. Without it, K8s uses spark.executor.cores as the CPU request, which may cause fractional requests or over-provisioning.',
      propertyName: 'spark.kubernetes.executor.request.cores',
      docsUrl: K8S_DOCS,
    });
  }

  return findings;
}

export function parseSparkConfig(text: string): Record<string, string> {
  const config: Record<string, string> = {};
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    for (const sep of ['=', ':', ' ', '\t']) {
      const idx = line.indexOf(sep);
      if (idx > 0) {
        const key = line.slice(0, idx).trim().replace(/^["']|["']$/g, '');
        const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
        if (key.startsWith('spark.')) {
          config[key] = val;
        }
        break;
      }
    }
  }
  return config;
}
