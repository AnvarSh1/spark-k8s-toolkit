import * as k8s from '@kubernetes/client-node';
import type { Config } from '../config.js';

function getKubeConfig(config: Config): k8s.KubeConfig {
  const kc = new k8s.KubeConfig();
  kc.loadFromDefault();
  if (config.kubeContext) {
    kc.setCurrentContext(config.kubeContext);
  }
  return kc;
}

export async function getApiServer(config: Config): Promise<string> {
  const kc = getKubeConfig(config);
  const cluster = kc.getCurrentCluster();
  if (!cluster) throw new Error('No current cluster in kubeconfig');
  return cluster.server;
}

export async function listNodes(config: Config) {
  const kc = getKubeConfig(config);
  const coreApi = kc.makeApiClient(k8s.CoreV1Api);
  const { items } = await coreApi.listNode();
  return items.map((node) => ({
    name: node.metadata?.name,
    allocatableCpu: node.status?.allocatable?.['cpu'],
    allocatableMemory: node.status?.allocatable?.['memory'],
    capacity: {
      cpu: node.status?.capacity?.['cpu'],
      memory: node.status?.capacity?.['memory'],
    },
    labels: node.metadata?.labels,
  }));
}

export async function deleteDriverPod(config: Config, namespace: string, podName: string): Promise<void> {
  const kc = getKubeConfig(config);
  const coreApi = kc.makeApiClient(k8s.CoreV1Api);
  await coreApi.deleteNamespacedPod({ name: podName, namespace });
}

export interface PodStatus {
  phase: string | undefined;
  finishedAt: string | undefined;
}

export async function getPodPhase(config: Config, namespace: string, podName: string): Promise<string | undefined> {
  const result = await getPodStatus(config, namespace, podName);
  return result?.phase;
}

export async function getPodStatus(config: Config, namespace: string, podName: string): Promise<PodStatus | undefined> {
  const kc = getKubeConfig(config);
  const coreApi = kc.makeApiClient(k8s.CoreV1Api);
  try {
    const pod = await coreApi.readNamespacedPod({ name: podName, namespace });
    const phase = pod.status?.phase ?? undefined;
    const terminated = pod.status?.containerStatuses?.[0]?.state?.terminated;
    const finishedAt = terminated?.finishedAt
      ? new Date(terminated.finishedAt).toISOString()
      : undefined;
    return { phase, finishedAt };
  } catch {
    return undefined;
  }
}

export async function streamPodLogs(
  config: Config,
  namespace: string,
  podName: string,
  onLine: (line: string) => void,
): Promise<AbortController> {
  const kc = getKubeConfig(config);
  const log = new k8s.Log(kc);

  const { Writable } = await import('node:stream');

  let buffer = '';
  const dest = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        onLine(line);
      }
      callback();
    },
    final(callback) {
      if (buffer) onLine(buffer);
      callback();
    },
  });

  const abort = await log.log(namespace, podName, '', dest, {
    follow: true,
    tailLines: 1000,
  });

  return abort;
}

export async function getPodsForRun(
  config: Config,
  namespace: string,
  labelPrefix: string,
  runId: string,
) {
  const kc = getKubeConfig(config);
  const coreApi = kc.makeApiClient(k8s.CoreV1Api);
  const { items } = await coreApi.listNamespacedPod({
    namespace,
    labelSelector: `${labelPrefix}/run-id=${runId}`,
  });
  return items.map((pod) => ({
    name: pod.metadata?.name,
    phase: pod.status?.phase,
    role: pod.metadata?.labels?.[`${labelPrefix}/role`] || (pod.metadata?.name?.includes('driver') ? 'driver' : 'executor'),
    startTime: pod.status?.startTime,
  }));
}

export async function findDriverPod(
  config: Config,
  namespace: string,
  labelPrefix: string,
  runId: string,
): Promise<{ name: string; phase: string | undefined } | undefined> {
  const kc = getKubeConfig(config);
  const coreApi = kc.makeApiClient(k8s.CoreV1Api);
  const { items } = await coreApi.listNamespacedPod({
    namespace,
    labelSelector: `${labelPrefix}/run-id=${runId},spark-role=driver`,
  });
  const pod = items[0];
  if (!pod?.metadata?.name) return undefined;
  return { name: pod.metadata.name, phase: pod.status?.phase ?? undefined };
}
