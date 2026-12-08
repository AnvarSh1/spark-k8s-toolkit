import type { FastifyInstance } from 'fastify';
import type { Repo } from '../db/repo.js';
import type { RunTracker } from '../jobs/tracker.js';

export function registerRunStatusRoute(app: FastifyInstance, repo: Repo, tracker: RunTracker) {
  app.get<{ Params: { id: string } }>('/api/runs/:id/status', async (request, reply) => {
    const run = repo.getRun(request.params.id);
    if (!run) return reply.status(404).send({ error: 'Run not found' });

    return {
      id: run.id,
      state: run.state,
      driverPod: run.driver_pod,
      startedAt: run.started_at,
      finishedAt: run.finished_at,
      error: run.error,
    };
  });

  app.get<{ Params: { id: string } }>('/api/runs/:id/events', async (request, reply) => {
    const run = repo.getRun(request.params.id);
    if (!run) return reply.status(404).send({ error: 'Run not found' });

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });

    reply.raw.write(`data: ${JSON.stringify({ state: run.state })}\n\n`);

    if (['SUCCEEDED', 'FAILED', 'KILLED'].includes(run.state)) {
      reply.raw.end();
      return;
    }

    const unsubscribe = tracker.onStateChange(run.id, (newState) => {
      reply.raw.write(`data: ${JSON.stringify({ state: newState })}\n\n`);

      if (['SUCCEEDED', 'FAILED', 'KILLED'].includes(newState)) {
        reply.raw.end();
      }
    });

    request.raw.on('close', () => {
      unsubscribe();
    });
  });
}
