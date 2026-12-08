export type SparkVersion = '2.4' | '3.x' | '4.x';
export type JobType = 'jvm' | 'pyspark' | 'r';
export type AllocationMode = 'static' | 'dynamic';

export interface NodeSpec {
  vcpu: number;
  memoryMib: number;
  allocatableCpu?: number;
  allocatableMemoryMib?: number;
}

export interface ExecutorConfig {
  cores: number;
  memoryMib: number;
  memoryOverheadMib?: number;
  overheadFactor?: number;
  offHeapMib: number;
  pysparkMemoryMib: number;
}

export interface DynamicAllocationConfig {
  minExecutors: number;
  initialExecutors: number;
  maxExecutors: number;
}

export interface CalculatorInput {
  node: NodeSpec;
  executor: ExecutorConfig;
  sparkVersion: SparkVersion;
  jobType: JobType;
  allocationMode: AllocationMode;
  executorCount?: number;
  dynamicConfig?: DynamicAllocationConfig;
}

export interface Warning {
  message: string;
  severity: 'info' | 'warning' | 'error';
  docsUrl: string;
  propertyName: string;
}

export interface Recommendation {
  executorCores: number;
  executorMemoryMib: number;
  executorsPerNode: number;
  wastedCpu: number;
  wastedMemoryMib: number;
  explanation: string;
}

export interface CostInput {
  nodePricePerHour: number;
  spotPricePerHour?: number;
  runtimeHours: number;
}

export interface CostResult {
  costPerNodeHour: number;
  costPerExecutorHour: number;
  totalNodeHours: number;
  totalCost: number;
  spotCost?: number;
  spotSavingsPct?: number;
  recommendedTotalCost?: number;
  recommendedSavingsPct?: number;
}

export interface PackingResult {
  overheadMib: number;
  podMemoryMib: number;
  executorsPerNode: number;
  wastedCpu: number;
  wastedMemoryMib: number;
  warnings: Warning[];
  configSnippet: string;
  yamlSnippet: string;
  recommendation: Recommendation | null;
  nodesNeeded: number | null;
  nodesAtPeak: number | null;
  explanation: Record<string, string>;
  cost?: CostResult;
}
