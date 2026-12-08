import type {
  CalculatorInput,
  CostInput,
  CostResult,
  JobType,
  PackingResult,
  Recommendation,
  SparkVersion,
  Warning,
} from './types.js';
import { getDocsUrl, getVersionInfo } from './versions.js';

export function calculateOverhead(
  executorMemoryMib: number,
  jobType: JobType,
  sparkVersion: SparkVersion,
  explicitOverheadMib?: number,
  overheadFactor?: number,
): number {
  if (explicitOverheadMib !== undefined) return explicitOverheadMib;

  const info = getVersionInfo(sparkVersion);
  const defaultFactor = (jobType === 'pyspark' || jobType === 'r')
    ? info.defaultNonJvmOverheadFactor
    : info.defaultJvmOverheadFactor;
  const factor = overheadFactor ?? defaultFactor;
  return Math.max(info.minOverheadMib, Math.ceil(factor * executorMemoryMib));
}

export function calculatePodMemory(
  executorMemoryMib: number,
  overheadMib: number,
  offHeapMib = 0,
  pysparkMemoryMib = 0,
): number {
  return executorMemoryMib + overheadMib + offHeapMib + pysparkMemoryMib;
}

export function calculatePacking(
  allocatableCpuMillicores: number,
  allocatableMemoryMib: number,
  executorCores: number,
  podMemoryMib: number,
): { executorsPerNode: number; wastedCpu: number; wastedMemoryMib: number } {
  if (executorCores <= 0 || podMemoryMib <= 0) {
    return { executorsPerNode: 0, wastedCpu: 0, wastedMemoryMib: 0 };
  }

  const executorCpuMillicores = executorCores * 1000;
  const executorsByCpu = Math.floor(allocatableCpuMillicores / executorCpuMillicores);
  const executorsByMem = Math.floor(allocatableMemoryMib / podMemoryMib);
  const executorsPerNode = Math.min(executorsByCpu, executorsByMem);

  const wastedCpuMillicores = allocatableCpuMillicores - executorsPerNode * executorCpuMillicores;
  const wastedMemoryMib = allocatableMemoryMib - executorsPerNode * podMemoryMib;

  return { executorsPerNode, wastedCpu: wastedCpuMillicores / 1000, wastedMemoryMib };
}

function calculateNodesNeeded(executorCount: number, executorsPerNode: number): number {
  if (executorsPerNode <= 0) return 0;
  return Math.ceil(executorCount / executorsPerNode);
}

function generateWarnings(
  inp: CalculatorInput,
  overheadMib: number,
  executorsPerNode: number,
  wastedCpu: number,
  wastedMemoryMib: number,
): Warning[] {
  const warnings: Warning[] = [];
  const info = getVersionInfo(inp.sparkVersion);
  const docsUrl = getDocsUrl(inp.sparkVersion);

  if (info.deprecated) {
    warnings.push({
      message: `${info.label} is deprecated and no longer recommended for production use.`,
      severity: 'warning',
      docsUrl,
      propertyName: '',
    });
  }

  if (inp.jobType === 'pyspark' || inp.jobType === 'r') {
    if (
      inp.executor.memoryOverheadMib === undefined &&
      inp.executor.overheadFactor !== undefined &&
      inp.executor.overheadFactor < 0.4
    ) {
      warnings.push({
        message: `Overhead factor ${inp.executor.overheadFactor} is below the recommended 0.4 for ${inp.jobType} jobs. PySpark/R jobs need extra memory for the Python/R process. Risk of OOMKill.`,
        severity: 'error',
        docsUrl,
        propertyName: info.overheadFactorProperty,
      });
    }
  }

  if (overheadMib < 384) {
    warnings.push({
      message: 'Memory overhead is below 384 MiB (Spark\'s minimum). Risk of OOMKill.',
      severity: 'error',
      docsUrl,
      propertyName: 'spark.executor.memoryOverhead',
    });
  }

  if (inp.allocationMode === 'dynamic') {
    if (!info.hasDynamicAllocationOnK8s) {
      warnings.push({
        message: `Dynamic allocation is not supported on Kubernetes in ${info.label}. It was listed as Future Work in the docs.`,
        severity: 'error',
        docsUrl,
        propertyName: '',
      });
    } else if (!info.shuffleTrackingEnabledByDefault) {
      warnings.push({
        message: 'Dynamic allocation on Kubernetes requires shuffle tracking. Set spark.dynamicAllocation.shuffleTracking.enabled=true, because Kubernetes has no external shuffle service.',
        severity: 'warning',
        docsUrl,
        propertyName: info.shuffleTrackingProperty,
      });
    }
  }

  if (executorsPerNode === 0) {
    warnings.push({
      message: 'No executors fit on this node. The executor pod is larger than node allocatable resources.',
      severity: 'error',
      docsUrl,
      propertyName: '',
    });
  } else {
    const allocCpu = inp.node.allocatableCpu ?? inp.node.vcpu;
    const allocMem = inp.node.allocatableMemoryMib ?? inp.node.memoryMib;
    const cpuWastePct = allocCpu > 0 ? (wastedCpu / allocCpu) * 100 : 0;
    const memWastePct = allocMem > 0 ? (wastedMemoryMib / allocMem) * 100 : 0;

    if (cpuWastePct > 25) {
      warnings.push({
        message: `CPU waste is ${cpuWastePct.toFixed(0)}% per node. Consider adjusting executor cores for better packing.`,
        severity: 'warning',
        docsUrl,
        propertyName: 'spark.executor.cores',
      });
    }
    if (memWastePct > 25) {
      warnings.push({
        message: `Memory waste is ${memWastePct.toFixed(0)}% per node. Consider adjusting executor memory for better packing.`,
        severity: 'warning',
        docsUrl,
        propertyName: 'spark.executor.memory',
      });
    }
  }

  return warnings;
}

function suggestBetterPacking(inp: CalculatorInput): Recommendation | null {
  const allocCpuMc = Math.floor((inp.node.allocatableCpu ?? inp.node.vcpu) * 1000);
  const allocMem = inp.node.allocatableMemoryMib ?? inp.node.memoryMib;

  let best: Recommendation | null = null;
  let bestWaste = Infinity;

  for (let cores = 1; cores <= Math.min(Math.floor(allocCpuMc / 1000), 16); cores++) {
    const targetExecs = Math.floor(allocCpuMc / (cores * 1000));
    if (targetExecs <= 0) continue;

    const targetMemPerPod = Math.floor(allocMem / targetExecs);
    const overhead = calculateOverhead(0, inp.jobType, inp.sparkVersion);
    if (targetMemPerPod < overhead + 512) continue;

    const executorMem = targetMemPerPod - overhead - inp.executor.offHeapMib - inp.executor.pysparkMemoryMib;
    if (executorMem < 512) continue;

    const realOverhead = calculateOverhead(executorMem, inp.jobType, inp.sparkVersion, undefined, inp.executor.overheadFactor);
    const podMem = calculatePodMemory(executorMem, realOverhead, inp.executor.offHeapMib, inp.executor.pysparkMemoryMib);

    const { executorsPerNode, wastedCpu, wastedMemoryMib } = calculatePacking(allocCpuMc, allocMem, cores, podMem);
    if (executorsPerNode <= 0) continue;

    const waste = wastedCpu * 1000 + wastedMemoryMib;
    if (waste < bestWaste) {
      bestWaste = waste;
      best = {
        executorCores: cores,
        executorMemoryMib: executorMem,
        executorsPerNode,
        wastedCpu,
        wastedMemoryMib,
        explanation: `Use ${cores} cores and ${executorMem} MiB memory per executor to fit ${executorsPerNode} executors per node with ${wastedCpu.toFixed(2)} vCPU and ${wastedMemoryMib} MiB memory wasted.`,
      };
    }
  }

  if (best && best.executorCores === inp.executor.cores && best.executorMemoryMib === inp.executor.memoryMib) {
    return null;
  }
  return best;
}

function generateConfigSnippet(inp: CalculatorInput, _overheadMib: number): string {
  const info = getVersionInfo(inp.sparkVersion);
  const lines: string[] = [];

  lines.push(`spark.executor.cores              ${inp.executor.cores}`);
  lines.push(`spark.executor.memory             ${inp.executor.memoryMib}m`);

  if (inp.executor.memoryOverheadMib !== undefined) {
    lines.push(`spark.executor.memoryOverhead      ${inp.executor.memoryOverheadMib}m`);
  } else if (inp.executor.overheadFactor !== undefined) {
    const prop = info.hasPerRoleOverheadFactor ? info.perRoleOverheadFactorProperty : info.overheadFactorProperty;
    lines.push(`${prop}  ${inp.executor.overheadFactor}`);
  }

  if (inp.executor.offHeapMib > 0) {
    lines.push('spark.memory.offHeap.enabled       true');
    lines.push(`spark.memory.offHeap.size          ${inp.executor.offHeapMib}m`);
  }
  if (inp.executor.pysparkMemoryMib > 0) {
    lines.push(`spark.executor.pyspark.memory      ${inp.executor.pysparkMemoryMib}m`);
  }

  if (inp.allocationMode === 'static' && inp.executorCount !== undefined) {
    lines.push(`spark.executor.instances           ${inp.executorCount}`);
  } else if (inp.allocationMode === 'dynamic' && inp.dynamicConfig) {
    lines.push('spark.dynamicAllocation.enabled    true');
    lines.push(`spark.dynamicAllocation.minExecutors  ${inp.dynamicConfig.minExecutors}`);
    lines.push(`spark.dynamicAllocation.initialExecutors  ${inp.dynamicConfig.initialExecutors}`);
    lines.push(`spark.dynamicAllocation.maxExecutors  ${inp.dynamicConfig.maxExecutors}`);
    if (info.hasDynamicAllocationOnK8s && info.shuffleTrackingProperty) {
      lines.push(`${info.shuffleTrackingProperty}  true`);
    }
  }

  return lines.join('\n');
}

function generateYamlSnippet(inp: CalculatorInput, overheadMib: number): string {
  const info = getVersionInfo(inp.sparkVersion);
  const confLines: string[] = [];

  confLines.push(`    spark.executor.cores: "${inp.executor.cores}"`);
  confLines.push(`    spark.executor.memory: "${inp.executor.memoryMib}m"`);

  if (inp.executor.memoryOverheadMib !== undefined) {
    confLines.push(`    spark.executor.memoryOverhead: "${inp.executor.memoryOverheadMib}m"`);
  } else if (inp.executor.overheadFactor !== undefined) {
    const prop = info.hasPerRoleOverheadFactor ? info.perRoleOverheadFactorProperty : info.overheadFactorProperty;
    confLines.push(`    ${prop}: "${inp.executor.overheadFactor}"`);
  }

  if (inp.executor.offHeapMib > 0) {
    confLines.push('    spark.memory.offHeap.enabled: "true"');
    confLines.push(`    spark.memory.offHeap.size: "${inp.executor.offHeapMib}m"`);
  }
  if (inp.executor.pysparkMemoryMib > 0) {
    confLines.push(`    spark.executor.pyspark.memory: "${inp.executor.pysparkMemoryMib}m"`);
  }

  if (inp.allocationMode === 'static' && inp.executorCount !== undefined) {
    confLines.push(`    spark.executor.instances: "${inp.executorCount}"`);
  } else if (inp.allocationMode === 'dynamic' && inp.dynamicConfig) {
    confLines.push('    spark.dynamicAllocation.enabled: "true"');
    confLines.push(`    spark.dynamicAllocation.minExecutors: "${inp.dynamicConfig.minExecutors}"`);
    confLines.push(`    spark.dynamicAllocation.initialExecutors: "${inp.dynamicConfig.initialExecutors}"`);
    confLines.push(`    spark.dynamicAllocation.maxExecutors: "${inp.dynamicConfig.maxExecutors}"`);
    if (info.hasDynamicAllocationOnK8s && info.shuffleTrackingProperty) {
      confLines.push(`    ${info.shuffleTrackingProperty}: "true"`);
    }
  }

  const instances = inp.executorCount ?? inp.dynamicConfig?.initialExecutors ?? 1;

  return `apiVersion: sparkoperator.k8s.io/v1beta2
kind: SparkApplication
metadata:
  name: my-spark-app
spec:
  type: Scala
  mode: cluster
  sparkConf:
${confLines.join('\n')}
  executor:
    cores: ${inp.executor.cores}
    memory: "${inp.executor.memoryMib}m"
    memoryOverhead: "${overheadMib}m"
    instances: ${instances}`;
}

function buildExplanation(
  inp: CalculatorInput,
  overheadMib: number,
  podMemoryMib: number,
  executorsPerNode: number,
  wastedCpu: number,
  wastedMemoryMib: number,
): Record<string, string> {
  const info = getVersionInfo(inp.sparkVersion);
  const allocCpu = inp.node.allocatableCpu ?? inp.node.vcpu;
  const allocMem = inp.node.allocatableMemoryMib ?? inp.node.memoryMib;

  let factorDesc: string;
  if (inp.executor.memoryOverheadMib !== undefined) {
    factorDesc = `Explicit override: ${inp.executor.memoryOverheadMib} MiB`;
  } else {
    let factor = inp.executor.overheadFactor;
    if (factor === undefined) {
      factor = (inp.jobType === 'pyspark' || inp.jobType === 'r')
        ? info.defaultNonJvmOverheadFactor
        : info.defaultJvmOverheadFactor;
    }
    factorDesc = `max(${info.minOverheadMib} MiB, ${factor} × ${inp.executor.memoryMib} MiB) = max(${info.minOverheadMib}, ${Math.ceil(factor * inp.executor.memoryMib)}) = ${overheadMib} MiB`;
  }

  const parts = [`${inp.executor.memoryMib} (executor memory)`, `${overheadMib} (overhead)`];
  if (inp.executor.offHeapMib) parts.push(`${inp.executor.offHeapMib} (off-heap)`);
  if (inp.executor.pysparkMemoryMib) parts.push(`${inp.executor.pysparkMemoryMib} (pyspark.memory)`);

  return {
    overhead: `Memory overhead = ${factorDesc}`,
    pod_memory: `Pod memory request = ${parts.join(' + ')} = ${podMemoryMib} MiB`,
    packing: `Executors per node = min(floor(${allocCpu} vCPU / ${inp.executor.cores} cores), floor(${allocMem} MiB / ${podMemoryMib} MiB)) = min(${Math.floor(allocCpu * 1000 / (inp.executor.cores * 1000))}, ${Math.floor(allocMem / podMemoryMib)}) = ${executorsPerNode}`,
    waste: `Wasted per node: ${wastedCpu.toFixed(2)} vCPU, ${wastedMemoryMib} MiB memory`,
  };
}

export function calculateCost(
  packing: PackingResult,
  costInput: CostInput,
  nodeCount: number,
): CostResult {
  if (packing.executorsPerNode <= 0) {
    return {
      costPerNodeHour: costInput.nodePricePerHour,
      costPerExecutorHour: 0,
      totalNodeHours: 0,
      totalCost: 0,
    };
  }

  const costPerExecutorHour = costInput.nodePricePerHour / packing.executorsPerNode;
  const totalNodeHours = nodeCount * costInput.runtimeHours;
  const totalCost = totalNodeHours * costInput.nodePricePerHour;

  let spotCost: number | undefined;
  let spotSavingsPct: number | undefined;
  if (costInput.spotPricePerHour !== undefined) {
    spotCost = totalNodeHours * costInput.spotPricePerHour;
    spotSavingsPct = totalCost > 0 ? ((totalCost - spotCost) / totalCost) * 100 : 0;
  }

  let recommendedTotalCost: number | undefined;
  let recommendedSavingsPct: number | undefined;
  if (packing.recommendation && packing.recommendation.executorsPerNode > 0) {
    const executorCount = nodeCount * packing.executorsPerNode;
    const recNodes = calculateNodesNeeded(executorCount, packing.recommendation.executorsPerNode);
    recommendedTotalCost = recNodes * costInput.runtimeHours * costInput.nodePricePerHour;
    if (totalCost > 0) {
      recommendedSavingsPct = ((totalCost - recommendedTotalCost) / totalCost) * 100;
    }
  }

  return {
    costPerNodeHour: costInput.nodePricePerHour,
    costPerExecutorHour,
    totalNodeHours,
    totalCost,
    spotCost,
    spotSavingsPct,
    recommendedTotalCost,
    recommendedSavingsPct,
  };
}

export function calculate(inp: CalculatorInput): PackingResult {
  const allocCpuMc = Math.floor((inp.node.allocatableCpu ?? inp.node.vcpu) * 1000);
  const allocMem = inp.node.allocatableMemoryMib ?? inp.node.memoryMib;

  const overheadMib = calculateOverhead(
    inp.executor.memoryMib,
    inp.jobType,
    inp.sparkVersion,
    inp.executor.memoryOverheadMib,
    inp.executor.overheadFactor,
  );

  const podMemoryMib = calculatePodMemory(
    inp.executor.memoryMib,
    overheadMib,
    inp.executor.offHeapMib,
    inp.executor.pysparkMemoryMib,
  );

  const { executorsPerNode, wastedCpu, wastedMemoryMib } = calculatePacking(
    allocCpuMc, allocMem, inp.executor.cores, podMemoryMib,
  );

  const warnings = generateWarnings(inp, overheadMib, executorsPerNode, wastedCpu, wastedMemoryMib);
  const recommendation = suggestBetterPacking(inp);
  const explanation = buildExplanation(inp, overheadMib, podMemoryMib, executorsPerNode, wastedCpu, wastedMemoryMib);

  let nodesNeeded: number | null = null;
  let nodesAtPeak: number | null = null;
  if (inp.allocationMode === 'static' && inp.executorCount !== undefined) {
    nodesNeeded = calculateNodesNeeded(inp.executorCount, executorsPerNode);
  } else if (inp.allocationMode === 'dynamic' && inp.dynamicConfig) {
    nodesAtPeak = calculateNodesNeeded(inp.dynamicConfig.maxExecutors, executorsPerNode);
  }

  const configSnippet = generateConfigSnippet(inp, overheadMib);
  const yamlSnippet = generateYamlSnippet(inp, overheadMib);

  return {
    overheadMib,
    podMemoryMib,
    executorsPerNode,
    wastedCpu,
    wastedMemoryMib,
    warnings,
    configSnippet,
    yamlSnippet,
    recommendation,
    nodesNeeded,
    nodesAtPeak,
    explanation,
  };
}
