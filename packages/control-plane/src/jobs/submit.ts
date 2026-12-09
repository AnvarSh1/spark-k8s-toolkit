import { spawn } from 'node:child_process';
import type { Config } from '../config.js';
import type { Repo } from '../db/repo.js';
import { buildSparkSubmitArgs, type SubmitInput } from './arg-builder.js';

export type RunState = 'SUBMITTING' | 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'UNKNOWN' | 'KILLED';

export function podPhaseToState(phase: string | undefined): RunState {
  switch (phase) {
    case 'Pending': return 'PENDING';
    case 'Running': return 'RUNNING';
    case 'Succeeded': return 'SUCCEEDED';
    case 'Failed': return 'FAILED';
    default: return 'UNKNOWN';
  }
}

export interface SubmitResult {
  runId: string;
  driverPod?: string;
  error?: string;
}

export async function submitJob(
  input: SubmitInput,
  jobId: string,
  apiServer: string,
  config: Config,
  repo: Repo,
): Promise<SubmitResult> {
  const run = repo.createRun(jobId, JSON.stringify(input.config), false);

  const { args } = buildSparkSubmitArgs(input, apiServer, run.id, jobId, config);

  return new Promise<SubmitResult>((resolve) => {
    const child = spawn(config.sparkSubmitPath, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env },
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });

    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });

    child.on('close', (code) => {
      if (code === 0) {
        const combined = stdout + stderr;
        const driverPod = extractDriverPod(combined);
        if (!driverPod) {
          console.log('[submit] spark-submit succeeded but no pod name found in output. stdout tail:', stdout.slice(-500));
        }
        repo.updateRun(run.id, {
          state: 'PENDING',
          driver_pod: driverPod ?? null,
        });
        resolve({ runId: run.id, driverPod: driverPod ?? undefined });
      } else {
        const errorMsg = (stderr.length > 4000
          ? stderr.slice(0, 2000) + '\n…truncated…\n' + stderr.slice(-2000)
          : stderr) || `spark-submit exited with code ${code}`;
        repo.updateRun(run.id, {
          state: 'FAILED',
          error: errorMsg,
          finished_at: new Date().toISOString(),
        });
        resolve({ runId: run.id, error: errorMsg });
      }
    });

    child.on('error', (err) => {
      repo.updateRun(run.id, {
        state: 'FAILED',
        error: err.message,
        finished_at: new Date().toISOString(),
      });
      resolve({ runId: run.id, error: err.message });
    });
  });
}

function extractDriverPod(output: string): string | undefined {
  const match = output.match(/pod name: (\S+)/i);
  return match?.[1];
}
