import type { FastifyInstance } from 'fastify';
import type { Repo } from '../db/repo.js';

export function registerScheduleRoutes(app: FastifyInstance, repo: Repo) {
  app.get('/api/schedules', async () => repo.listSchedules());

  app.get<{ Params: { id: string } }>('/api/schedules/:id', async (request, reply) => {
    const s = repo.getSchedule(request.params.id);
    if (!s) return reply.status(404).send({ error: 'Schedule not found' });
    return s;
  });

  app.post<{
    Body: {
      jobId: string;
      cron: string;
      timezone?: string;
      concurrencyPolicy?: string;
      enabled?: boolean;
      nextRunAt?: string;
    };
  }>('/api/schedules', async (request, reply) => {
    const { jobId, cron, timezone = 'UTC', concurrencyPolicy = 'forbid', enabled = true, nextRunAt } = request.body;
    const job = repo.getJob(jobId);
    if (!job) return reply.status(400).send({ error: 'Job not found' });

    const s = repo.createSchedule({
      job_id: jobId,
      cron,
      timezone,
      concurrency_policy: concurrencyPolicy,
      enabled: enabled ? 1 : 0,
      next_run_at: nextRunAt ?? null,
    });
    return reply.status(201).send(s);
  });

  app.put<{
    Params: { id: string };
    Body: { cron?: string; timezone?: string; concurrencyPolicy?: string; enabled?: boolean };
  }>('/api/schedules/:id', async (request, reply) => {
    const fields: Record<string, unknown> = {};
    if (request.body.cron !== undefined) fields.cron = request.body.cron;
    if (request.body.timezone !== undefined) fields.timezone = request.body.timezone;
    if (request.body.concurrencyPolicy !== undefined) fields.concurrency_policy = request.body.concurrencyPolicy;
    if (request.body.enabled !== undefined) fields.enabled = request.body.enabled ? 1 : 0;

    const s = repo.updateSchedule(request.params.id, fields);
    if (!s) return reply.status(404).send({ error: 'Schedule not found' });
    return s;
  });

  app.delete<{ Params: { id: string } }>('/api/schedules/:id', async (request, reply) => {
    const ok = repo.deleteSchedule(request.params.id);
    if (!ok) return reply.status(404).send({ error: 'Schedule not found' });
    return { deleted: true };
  });
}
