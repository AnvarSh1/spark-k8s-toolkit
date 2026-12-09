import type { FastifyInstance } from 'fastify';
import type { Repo, JobRow } from '../db/repo.js';
import type { Config } from '../config.js';
import { submitInputSchema } from '../jobs/arg-builder.js';
import { submitJob } from '../jobs/submit.js';
import { getApiServer } from '../k8s/client.js';

export function registerJobRoutes(app: FastifyInstance, repo: Repo, config: Config) {
  app.post<{ Body: unknown }>('/api/jobs', async (request, reply) => {
    const parsed = submitInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }
    const job = repo.createJob({
      name: parsed.data.name,
      namespace: parsed.data.namespace,
      image: parsed.data.image,
      main_class: parsed.data.mainClass ?? null,
      main_application_file: parsed.data.mainApplicationFile,
      service_account: parsed.data.serviceAccount,
      spark_version: '3.x',
      job_type: 'jvm',
      config: JSON.stringify(parsed.data.config),
      args: JSON.stringify(parsed.data.args),
      template_id: null,
    });
    return reply.status(201).send(job);
  });

  app.get('/api/jobs', async () => {
    return repo.listJobs();
  });

  app.get<{ Params: { id: string } }>('/api/jobs/:id', async (request, reply) => {
    const job = repo.getJob(request.params.id);
    if (!job) return reply.status(404).send({ error: 'Job not found' });
    return job;
  });

  app.get<{ Params: { id: string } }>('/api/jobs/:id/runs', async (request, reply) => {
    const job = repo.getJob(request.params.id);
    if (!job) return reply.status(404).send({ error: 'Job not found' });
    return repo.listRunsForJob(request.params.id);
  });

  app.post<{ Params: { id: string }; Body: { overrideErrors?: boolean } }>('/api/jobs/:id/submit', async (request, reply) => {
    const job = repo.getJob(request.params.id);
    if (!job) return reply.status(404).send({ error: 'Job not found' });

    const jobConfig: Record<string, string> = JSON.parse(job.config);
    const jobArgs: string[] = JSON.parse(job.args || '[]');

    const apiServer = await getApiServer(config);

    const input = submitInputSchema.parse({
      name: job.name,
      namespace: job.namespace,
      image: job.image,
      mainClass: job.main_class ?? undefined,
      mainApplicationFile: job.main_application_file,
      serviceAccount: job.service_account,
      config: jobConfig,
      args: jobArgs,
    });

    const result = await submitJob(input, job.id, apiServer, config, repo);
    if (result.error) {
      return reply.status(500).send({ runId: result.runId, error: result.error });
    }
    return reply.status(201).send(result);
  });

  app.post<{ Params: { id: string } }>('/api/runs/:id/kill', async (request, reply) => {
    const run = repo.getRun(request.params.id);
    if (!run) return reply.status(404).send({ error: 'Run not found' });
    if (!['SUBMITTING', 'PENDING', 'RUNNING'].includes(run.state)) {
      return reply.status(409).send({ error: `Run is already ${run.state}` });
    }

    // Delete driver pod via K8s API
    if (run.driver_pod) {
      const job = repo.getJob(run.job_id);
      if (job) {
        try {
          const { deleteDriverPod } = await import('../k8s/client.js');
          await deleteDriverPod(config, job.namespace, run.driver_pod);
        } catch (err: unknown) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404) {
            // Pod already gone — treat as successful kill
          } else {
            request.log.error({ err, pod: run.driver_pod }, 'failed to delete driver pod');
            return reply.status(502).send({ error: 'Failed to delete driver pod' });
          }
        }
      }
    }

    repo.updateRun(run.id, {
      state: 'KILLED',
      finished_at: new Date().toISOString(),
    });

    return { runId: run.id, state: 'KILLED' };
  });

  app.get<{ Params: { id: string } }>('/api/runs/:id/logs', async (request, reply) => {
    const run = repo.getRun(request.params.id);
    if (!run) return reply.status(404).send({ error: 'Run not found' });

    if (run.logs) {
      return { logs: run.logs, live: false };
    }

    if (run.driver_pod && ['PENDING', 'RUNNING'].includes(run.state)) {
      const job = repo.getJob(run.job_id);
      if (job) {
        reply.raw.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
        });

        try {
          const { streamPodLogs } = await import('../k8s/client.js');
          await streamPodLogs(config, job.namespace, run.driver_pod, (line) => {
            reply.raw.write(`data: ${JSON.stringify(line)}\n\n`);
          });
        } catch (err) {
          reply.raw.write(`data: ${JSON.stringify({ error: String(err) })}\n\n`);
        }

        reply.raw.end();
        return;
      }
    }

    return { logs: null, live: false };
  });
}
