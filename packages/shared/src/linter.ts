// Extends LintFinding with an optional structured fix.

export interface LintFinding {
  rule: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  propertyName: string;
  docsUrl: string;
  fix?: StructuredFix;
}

export interface StructuredFix {
  property: string;
  value: string;
  reason: string;
  heuristic: boolean;
}

interface PropertyInfo {
  name: string;
  sinceVersion: string;
  docsUrl: string;
  unverified: boolean;
}

const PROPERTY_REGISTRY: PropertyInfo[] = [
  { name: 'spark.kubernetes.memoryOverheadFactor', sinceVersion: '2.4.0', docsUrl: 'https://archive.apache.org/dist/spark/docs/2.4.0/running-on-kubernetes.html#spark-properties', unverified: false },
  { name: 'spark.kubernetes.decommission.script', sinceVersion: '3.2.0', docsUrl: 'https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties', unverified: true },
  { name: 'spark.kubernetes.executor.decommissionLabel', sinceVersion: '3.3.0', docsUrl: 'https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties', unverified: false },
  { name: 'spark.kubernetes.executor.rollInterval', sinceVersion: '3.3.0', docsUrl: 'https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties', unverified: true },
  { name: 'spark.dynamicAllocation.shuffleTracking.enabled', sinceVersion: '3.0.0', docsUrl: 'https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#dynamic-allocation', unverified: false },
  { name: 'spark.decommission.enabled', sinceVersion: '3.1.0', docsUrl: 'https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#spark-properties', unverified: false },
  { name: 'spark.executor.memoryOverheadFactor', sinceVersion: '3.3.0', docsUrl: 'https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties', unverified: true },
];

const VERSION_THRESHOLDS: Record<string, string> = {
  '2.4': '2.4.0',
  '3.x': '3.5.0',
  '4.x': '4.0.0',
};

const DOCS_URLS: Record<string, Record<string, string>> = {
  '2.4': {
    k8s: 'https://archive.apache.org/dist/spark/docs/2.4.0/running-on-kubernetes.html#spark-properties',
    config: 'https://archive.apache.org/dist/spark/docs/2.4.0/configuration.html#application-properties',
  },
  '3.x': {
    k8s: 'https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html#spark-properties',
    config: 'https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html#application-properties',
  },
  '4.x': {
    k8s: 'https://spark.apache.org/docs/4.0.0/running-on-kubernetes.html#spark-properties',
    config: 'https://spark.apache.org/docs/4.0.0/configuration.html#application-properties',
  },
};

function getInt(config: Record<string, string>, key: string): number | undefined {
  const val = config[key];
  if (val === undefined) return undefined;
  const n = parseInt(val.trim().toLowerCase().replace(/[mg]$/, ''));
  return isNaN(n) ? undefined : n;
}

function getFloat(config: Record<string, string>, key: string): number | undefined {
  const val = config[key];
  if (val === undefined) return undefined;
  const n = parseFloat(val.trim());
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

function versionLt(a: string, b: string): boolean {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) < (pb[i] || 0)) return true;
    if ((pa[i] || 0) > (pb[i] || 0)) return false;
  }
  return false;
}

function docs(version: string, kind: string = 'k8s'): string {
  return (DOCS_URLS[version] || DOCS_URLS['3.x'])[kind];
}

export function lintConfig(
  config: Record<string, string>,
  sparkVersion: string = '3.x',
  jobType: string = 'jvm',
): LintFinding[] {
  const findings: LintFinding[] = [];

  const executorCores = getInt(config, 'spark.executor.cores');
  const executorMemory = getMemoryMib(config, 'spark.executor.memory');
  const overhead = getMemoryMib(config, 'spark.executor.memoryOverhead');
  const overheadFactor = getFloat(config, 'spark.executor.memoryOverheadFactor') ?? getFloat(config, 'spark.kubernetes.memoryOverheadFactor');
  const offHeapEnabled = getBool(config, 'spark.memory.offHeap.enabled');
  const offHeapSize = getMemoryMib(config, 'spark.memory.offHeap.size');
  const dynamicEnabled = getBool(config, 'spark.dynamicAllocation.enabled');
  const shuffleService = getBool(config, 'spark.shuffle.service.enabled');
  const shuffleTracking = getBool(config, 'spark.dynamicAllocation.shuffleTracking.enabled');
  const decommission = getBool(config, 'spark.decommission.enabled');
  const executorInstances = getInt(config, 'spark.executor.instances');
  const driverMemory = getMemoryMib(config, 'spark.driver.memory');
  const requestCores = config['spark.kubernetes.executor.request.cores'];
  const limitCores = getFloat(config, 'spark.kubernetes.executor.limit.cores');
  const requestCoresVal = getFloat(config, 'spark.kubernetes.executor.request.cores');
  const shufflePartitions = getInt(config, 'spark.sql.shuffle.partitions');
  const maxExecutors = getInt(config, 'spark.dynamicAllocation.maxExecutors');
  const aqeEnabled = getBool(config, 'spark.sql.adaptive.enabled');

  const versionThreshold = VERSION_THRESHOLDS[sparkVersion] || '3.5.0';

  // property-not-in-version
  for (const prop of PROPERTY_REGISTRY) {
    if (prop.name in config && versionLt(versionThreshold, prop.sinceVersion)) {
      const unverified = prop.unverified ? ' (unverified)' : '';
      findings.push({
        rule: 'property-not-in-version',
        severity: 'warning',
        message: `${prop.name} was added in Spark ${prop.sinceVersion}${unverified} and is not available in Spark ${sparkVersion}. It will be silently ignored.`,
        propertyName: prop.name,
        docsUrl: prop.docsUrl,
      });
    }
  }

  // cores-too-high
  if (executorCores !== undefined && executorCores > 5) {
    findings.push({
      rule: 'cores-too-high',
      severity: 'warning',
      message: `Executor cores set to ${executorCores}. Rule of thumb, not from the Spark docs: values above 5 increase GC pressure and reduce parallelism. Consider 4-5 cores per executor.`,
      propertyName: 'spark.executor.cores',
      docsUrl: docs(sparkVersion),
      fix: {
        property: 'spark.executor.cores',
        value: '5',
        reason: 'Reduce to 5 cores per executor for better parallelism',
        heuristic: true,
      },
    });
  }

  // overhead-too-low
  if (executorMemory !== undefined && overhead !== undefined) {
    const ratio = overhead / executorMemory;
    if (ratio < 0.10) {
      const recommended = Math.max(384, Math.round(executorMemory * 0.10));
      findings.push({
        rule: 'overhead-too-low',
        severity: 'warning',
        message: `Memory overhead (${overhead} MiB) is ${Math.round(ratio * 100)}% of executor memory. Below 10% risks OOMKilled pods. Spark default is max(384 MiB, 10%).`,
        propertyName: 'spark.executor.memoryOverhead',
        docsUrl: docs(sparkVersion),
        fix: {
          property: 'spark.executor.memoryOverhead',
          value: `${recommended}m`,
          reason: `Set to ${recommended} MiB (10% of executor memory, minimum 384 MiB)`,
          heuristic: false,
        },
      });
    }
    if (ratio > 0.50) {
      findings.push({
        rule: 'overhead-too-high',
        severity: 'warning',
        message: `Memory overhead (${overhead} MiB) is ${Math.round(ratio * 100)}% of executor memory. Above 50% is likely wasteful unless using heavy off-heap or PySpark UDFs.`,
        propertyName: 'spark.executor.memoryOverhead',
        docsUrl: docs(sparkVersion),
      });
    }
  }

  // pyspark-low-overhead
  if ((jobType === 'pyspark' || jobType === 'r') && executorMemory !== undefined) {
    let low = false;
    if (overheadFactor !== undefined && overheadFactor < 0.4) low = true;
    else if (overhead !== undefined && overhead < 0.4 * executorMemory) low = true;
    if (low) {
      findings.push({
        rule: 'pyspark-low-overhead',
        severity: 'warning',
        message: `For non-JVM jobs (${jobType}), Spark defaults memoryOverheadFactor to 0.40. The configured overhead is below that threshold, which risks OOMKilled pods from Python/R worker memory.`,
        propertyName: 'spark.executor.memoryOverheadFactor',
        docsUrl: docs(sparkVersion),
        fix: {
          property: 'spark.executor.memoryOverheadFactor',
          value: '0.4',
          reason: 'Set to Spark default for non-JVM jobs',
          heuristic: false,
        },
      });
    }
  }

  // dynamic-no-shuffle
  if (dynamicEnabled === true) {
    const hasShuffle = shuffleService === true || shuffleTracking === true;
    if (!hasShuffle) {
      findings.push({
        rule: 'dynamic-no-shuffle',
        severity: 'error',
        message: 'Dynamic allocation enabled without shuffle service or shuffle tracking. Executors with shuffle data will be killed, causing recomputation. Enable spark.dynamicAllocation.shuffleTracking.enabled (Spark 3.x+).',
        propertyName: 'spark.dynamicAllocation.shuffleTracking.enabled',
        docsUrl: docs(sparkVersion),
        fix: sparkVersion !== '2.4' ? {
          property: 'spark.dynamicAllocation.shuffleTracking.enabled',
          value: 'true',
          reason: 'Enable shuffle tracking to protect shuffle data during dynamic allocation',
          heuristic: false,
        } : undefined,
      });
    }
  }

  // no-decommission
  if (dynamicEnabled === true && decommission !== true) {
    findings.push({
      rule: 'no-decommission',
      severity: 'info',
      message: 'Consider enabling spark.decommission.enabled for graceful executor shutdown on Kubernetes. Prevents data loss during scale-down.',
      propertyName: 'spark.decommission.enabled',
      docsUrl: docs(sparkVersion),
      fix: sparkVersion !== '2.4' ? {
        property: 'spark.decommission.enabled',
        value: 'true',
        reason: 'Enable graceful executor decommissioning',
        heuristic: false,
      } : undefined,
    });
  }

  // single-executor
  if (executorInstances !== undefined && executorInstances === 1 && dynamicEnabled !== true) {
    findings.push({
      rule: 'single-executor',
      severity: 'warning',
      message: 'Only 1 executor instance configured. This is often a mistake — parallelism will be limited to spark.executor.cores.',
      propertyName: 'spark.executor.instances',
      docsUrl: docs(sparkVersion, 'config'),
    });
  }

  // no-driver-memory
  if (driverMemory === undefined && !('spark.driver.memory' in config)) {
    findings.push({
      rule: 'no-driver-memory',
      severity: 'info',
      message: 'Driver memory not set, defaults to 1g. Set explicitly for predictable behavior, especially with large collect() or broadcast joins.',
      propertyName: 'spark.driver.memory',
      docsUrl: docs(sparkVersion, 'config'),
      fix: {
        property: 'spark.driver.memory',
        value: '2g',
        reason: 'Set driver memory explicitly (2g is a common starting point)',
        heuristic: true,
      },
    });
  }

  // offheap-no-size
  if (offHeapEnabled === true && (offHeapSize === undefined || offHeapSize === 0)) {
    findings.push({
      rule: 'offheap-no-size',
      severity: 'error',
      message: 'Off-heap memory enabled but spark.memory.offHeap.size is not set or zero. Spark will fail to allocate off-heap memory.',
      propertyName: 'spark.memory.offHeap.size',
      docsUrl: docs(sparkVersion, 'config'),
    });
  }

  // no-request-cores
  if (requestCores === undefined && executorCores !== undefined) {
    findings.push({
      rule: 'no-request-cores',
      severity: 'info',
      message: 'spark.kubernetes.executor.request.cores sets the pod CPU request independently of spark.executor.cores. When unset, K8s uses spark.executor.cores as the CPU request.',
      propertyName: 'spark.kubernetes.executor.request.cores',
      docsUrl: docs(sparkVersion),
    });
  }

  // cores-exceed-limit
  if (limitCores !== undefined) {
    if (requestCoresVal !== undefined && requestCoresVal > limitCores) {
      findings.push({
        rule: 'cores-exceed-limit',
        severity: 'error',
        message: `spark.kubernetes.executor.request.cores (${requestCoresVal}) exceeds spark.kubernetes.executor.limit.cores (${limitCores}). The Kubernetes API server will reject the pod.`,
        propertyName: 'spark.kubernetes.executor.limit.cores',
        docsUrl: docs(sparkVersion),
        fix: {
          property: 'spark.kubernetes.executor.request.cores',
          value: String(limitCores),
          reason: `Set request.cores to match limit.cores (${limitCores})`,
          heuristic: false,
        },
      });
    } else if (executorCores !== undefined && executorCores > limitCores) {
      if (requestCoresVal !== undefined && requestCoresVal <= limitCores) {
        findings.push({
          rule: 'cores-exceed-limit',
          severity: 'warning',
          message: `spark.executor.cores (${executorCores}) exceeds spark.kubernetes.executor.limit.cores (${limitCores}), but request.cores (${requestCoresVal}) is within the limit. Pods will run but executors with more task slots than CPU will be throttled.`,
          propertyName: 'spark.kubernetes.executor.limit.cores',
          docsUrl: docs(sparkVersion),
        });
      } else {
        findings.push({
          rule: 'cores-exceed-limit',
          severity: 'error',
          message: `spark.executor.cores (${executorCores}) exceeds spark.kubernetes.executor.limit.cores (${limitCores}). When request.cores is unset, Spark uses executor cores as the CPU request, so the Kubernetes API server will reject the pod.`,
          propertyName: 'spark.kubernetes.executor.limit.cores',
          docsUrl: docs(sparkVersion),
          fix: {
            property: 'spark.executor.cores',
            value: String(limitCores),
            reason: `Reduce executor cores to match limit (${limitCores})`,
            heuristic: false,
          },
        });
      }
    }
  }

  // shuffle-partitions-low
  let totalCores: number | undefined;
  if (executorCores !== undefined) {
    if (executorInstances !== undefined) totalCores = executorInstances * executorCores;
    else if (maxExecutors !== undefined) totalCores = maxExecutors * executorCores;
  }
  if (totalCores !== undefined && shufflePartitions !== undefined && shufflePartitions < totalCores) {
    findings.push({
      rule: 'shuffle-partitions-low',
      severity: 'warning',
      message: `spark.sql.shuffle.partitions (${shufflePartitions}) is lower than total executor cores (${totalCores}). Some cores will be idle during shuffles. Note: adaptive query execution (AQE) can only reduce partitions, not add them.`,
      propertyName: 'spark.sql.shuffle.partitions',
      docsUrl: docs(sparkVersion, 'config'),
      fix: {
        property: 'spark.sql.shuffle.partitions',
        value: String(totalCores * 2),
        reason: `Set to ${totalCores * 2} (2x total cores) for balanced parallelism`,
        heuristic: true,
      },
    });
  }

  // shuffle-partitions-high (heuristic)
  if (totalCores !== undefined && shufflePartitions !== undefined && totalCores > 0) {
    const ratio = shufflePartitions / totalCores;
    if (ratio > 20) {
      const aqeAvailable = (sparkVersion === '3.x' || sparkVersion === '4.x') && aqeEnabled !== false;
      const baseMsg = `spark.sql.shuffle.partitions (${shufflePartitions}) is ${Math.round(ratio)}x total executor cores (${totalCores}). Rule of thumb, not from the Spark docs: very many small tasks add scheduling and driver overhead and may produce many small output files. This can be legitimate for very large shuffles — compare with your data size.`;
      const aqeNote = aqeAvailable ? ' AQE coalesces small shuffle partitions by default in Spark 3.2+, so a high starting value may be fine.' : '';
      findings.push({
        rule: 'shuffle-partitions-high',
        severity: ratio > 100 ? 'warning' : 'info',
        message: baseMsg + aqeNote,
        propertyName: 'spark.sql.shuffle.partitions',
        docsUrl: docs(sparkVersion, 'config'),
      });
    }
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

export function detectJobTypeFromConfig(text: string): string | null {
  const lower = text.toLowerCase();
  if (lower.includes('type: python') || lower.includes('type: pyspark')) return 'pyspark';
  if (lower.includes('.py') && (text.includes('mainApplicationFile') || text.includes('main-application-file'))) return 'pyspark';
  return null;
}

export function applyFixes(
  config: Record<string, string>,
  findings: LintFinding[],
  rules?: string[],
): { config: Record<string, string>; applied: string[] } {
  const result = { ...config };
  const applied: string[] = [];

  for (const finding of findings) {
    if (!finding.fix) continue;
    if (rules && !rules.includes(finding.rule)) continue;

    result[finding.fix.property] = finding.fix.value;
    applied.push(finding.rule);
  }

  return { config: result, applied };
}
