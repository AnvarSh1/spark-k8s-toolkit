import type { SparkVersion } from './types.js';

export interface VersionInfo {
  label: string;
  deprecated: boolean;
  docsK8sUrl: string;
  docsConfigUrl: string;
  docsPropertiesAnchor: string;
  overheadFactorProperty: string;
  defaultJvmOverheadFactor: number;
  defaultNonJvmOverheadFactor: number;
  minOverheadMib: number;
  hasPerRoleOverheadFactor: boolean;
  perRoleOverheadFactorProperty: string;
  hasDynamicAllocationOnK8s: boolean;
  shuffleTrackingProperty: string;
  shuffleTrackingEnabledByDefault: boolean;
  hasDecommissioning: boolean;
  decommissionScriptProperty: string;
  decommissionLabelProperty: string;
  executorRequestCoresProperty: string;
  hasDriverRequestCores: boolean;
  driverRequestCoresProperty: string;
  notes: string[];
}

export const VERSIONS: Record<SparkVersion, VersionInfo> = {
  '2.4': {
    label: 'Spark 2.4',
    deprecated: true,
    docsK8sUrl: 'https://archive.apache.org/dist/spark/docs/2.4.0/running-on-kubernetes.html',
    docsConfigUrl: 'https://archive.apache.org/dist/spark/docs/2.4.0/configuration.html',
    docsPropertiesAnchor: '#spark-properties',
    overheadFactorProperty: 'spark.kubernetes.memoryOverheadFactor',
    defaultJvmOverheadFactor: 0.1,
    defaultNonJvmOverheadFactor: 0.4,
    minOverheadMib: 384,
    hasPerRoleOverheadFactor: false,
    perRoleOverheadFactorProperty: '',
    hasDynamicAllocationOnK8s: false,
    shuffleTrackingProperty: '',
    shuffleTrackingEnabledByDefault: false,
    hasDecommissioning: false,
    decommissionScriptProperty: '',
    decommissionLabelProperty: '',
    executorRequestCoresProperty: 'spark.kubernetes.executor.request.cores',
    hasDriverRequestCores: false,
    driverRequestCoresProperty: '',
    notes: [
      'Dynamic allocation is not supported on Kubernetes in Spark 2.4.',
      'Decommissioning is not available (added in Spark 3.1+).',
      'spark.kubernetes.driver.request.cores is not available (added in Spark 3.0).',
    ],
  },
  '3.x': {
    label: 'Spark 3.x',
    deprecated: false,
    docsK8sUrl: 'https://archive.apache.org/dist/spark/docs/3.5.0/running-on-kubernetes.html',
    docsConfigUrl: 'https://archive.apache.org/dist/spark/docs/3.5.0/configuration.html',
    docsPropertiesAnchor: '#spark-properties',
    overheadFactorProperty: 'spark.kubernetes.memoryOverheadFactor',
    defaultJvmOverheadFactor: 0.1,
    defaultNonJvmOverheadFactor: 0.4,
    minOverheadMib: 384,
    hasPerRoleOverheadFactor: true,
    perRoleOverheadFactorProperty: 'spark.executor.memoryOverheadFactor',
    hasDynamicAllocationOnK8s: true,
    shuffleTrackingProperty: 'spark.dynamicAllocation.shuffleTracking.enabled',
    shuffleTrackingEnabledByDefault: false,
    hasDecommissioning: true,
    decommissionScriptProperty: 'spark.kubernetes.decommission.script',
    decommissionLabelProperty: 'spark.kubernetes.executor.decommissionLabel',
    executorRequestCoresProperty: 'spark.kubernetes.executor.request.cores',
    hasDriverRequestCores: true,
    driverRequestCoresProperty: 'spark.kubernetes.driver.request.cores',
    notes: [],
  },
  '4.x': {
    label: 'Spark 4.x',
    deprecated: false,
    docsK8sUrl: 'https://spark.apache.org/docs/4.0.0/running-on-kubernetes.html',
    docsConfigUrl: 'https://spark.apache.org/docs/4.0.0/configuration.html',
    docsPropertiesAnchor: '#spark-properties',
    overheadFactorProperty: 'spark.kubernetes.memoryOverheadFactor',
    defaultJvmOverheadFactor: 0.1,
    defaultNonJvmOverheadFactor: 0.4,
    minOverheadMib: 384,
    hasPerRoleOverheadFactor: true,
    perRoleOverheadFactorProperty: 'spark.executor.memoryOverheadFactor',
    hasDynamicAllocationOnK8s: true,
    shuffleTrackingProperty: 'spark.dynamicAllocation.shuffleTracking.enabled',
    shuffleTrackingEnabledByDefault: false,
    hasDecommissioning: true,
    decommissionScriptProperty: 'spark.kubernetes.decommission.script',
    decommissionLabelProperty: 'spark.kubernetes.executor.decommissionLabel',
    executorRequestCoresProperty: 'spark.kubernetes.executor.request.cores',
    hasDriverRequestCores: true,
    driverRequestCoresProperty: 'spark.kubernetes.driver.request.cores',
    notes: [],
  },
};

export function getVersionInfo(version: SparkVersion): VersionInfo {
  return VERSIONS[version];
}

export function getDocsUrl(version: SparkVersion, anchor?: string): string {
  const info = VERSIONS[version];
  return info.docsK8sUrl + (anchor || info.docsPropertiesAnchor);
}
