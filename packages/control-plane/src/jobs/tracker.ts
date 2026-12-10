import type { Config } from '../config.js';
import type { Repo, RunRow } from '../db/repo.js';
import { podPhaseToState, type RunState } from './submit.js';

export interface PodPollResult {
  phase: string | undefined;
  finishedAt: string | undefined;
}

export interface TrackerOptions {
  pollIntervalMs?: number;
  getPodPhase?: (config: Config, namespace: string, podName: string) => Promise<string | undefined>;
  getPodStatus?: (config: Config, namespace: string, podName: string) => Promise<PodPollResult | undefined>;
  findDriverPod?: (config: Config, namespace: string, labelPrefix: string, runId: string) => Promise<{ name: string; phase: string | undefined } | undefined>;
}

export class RunTracker {
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly pollMs: number;
  private readonly getPodPhase: TrackerOptions['getPodPhase'];
  private readonly getPodStatus: TrackerOptions['getPodStatus'];
  private readonly findDriverPod: TrackerOptions['findDriverPod'];
  private listeners = new Map<string, Set<(state: RunState) => void>>();

  constructor(
    private config: Config,
    private repo: Repo,
    options: TrackerOptions = {},
  ) {
    this.pollMs = options.pollIntervalMs ?? 5000;
    this.getPodPhase = options.getPodPhase;
    this.getPodStatus = options.getPodStatus;
    this.findDriverPod = options.findDriverPod;
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.poll(), this.pollMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  onStateChange(runId: string, callback: (state: RunState) => void): () => void {
    if (!this.listeners.has(runId)) {
      this.listeners.set(runId, new Set());
    }
    this.listeners.get(runId)!.add(callback);
    return () => {
      this.listeners.get(runId)?.delete(callback);
    };
  }

  async poll(): Promise<void> {
    const activeRuns = this.repo.getActiveRuns();

    for (const run of activeRuns) {
      const job = this.repo.getJob(run.job_id);
      if (!job) continue;

      try {
        let phase: string | undefined;
        let podFinishedAt: string | undefined;

        if (!run.driver_pod) {
          const finder = this.findDriverPod ?? (await import('../k8s/client.js')).findDriverPod;
          const found = await finder(this.config, job.namespace, this.config.labelPrefix, run.id);
          if (!found) continue;
          this.repo.updateRun(run.id, { driver_pod: found.name });
          phase = found.phase;
        } else if (this.getPodStatus) {
          const status = await this.getPodStatus(this.config, job.namespace, run.driver_pod);
          phase = status?.phase;
          podFinishedAt = status?.finishedAt;
        } else if (this.getPodPhase) {
          phase = await this.getPodPhase(this.config, job.namespace, run.driver_pod);
        } else {
          const { getPodStatus: realGetPodStatus } = await import('../k8s/client.js');
          const status = await realGetPodStatus(this.config, job.namespace, run.driver_pod);
          phase = status?.phase;
          podFinishedAt = status?.finishedAt;
        }

        const newState = podPhaseToState(phase);
        if (newState !== run.state) {
          this.transitionRun(run, newState, podFinishedAt);
        }
      } catch {
        // Pod query failed — skip this tick, retry next poll
      }
    }

    // Clean up listeners for finished runs
    for (const [runId] of this.listeners) {
      const run = this.repo.getRun(runId);
      if (run && isTerminal(run.state)) {
        this.listeners.delete(runId);
      }
    }
  }

  private transitionRun(run: RunRow, newState: RunState, podFinishedAt?: string): void {
    const updates: Partial<Pick<RunRow, 'state' | 'finished_at'>> = { state: newState };
    if (isTerminal(newState)) {
      updates.finished_at = podFinishedAt || new Date().toISOString();
    }
    this.repo.updateRun(run.id, updates);

    const callbacks = this.listeners.get(run.id);
    if (callbacks) {
      for (const cb of callbacks) {
        cb(newState);
      }
    }
  }
}

function isTerminal(state: string): boolean {
  return state === 'SUCCEEDED' || state === 'FAILED' || state === 'KILLED';
}
