import type { FastifyInstance } from 'fastify';
import type { Repo } from '../db/repo.js';

export function registerTemplateRoutes(app: FastifyInstance, repo: Repo) {
  app.get('/api/templates', async () => repo.listTemplates());

  app.get<{ Params: { id: string } }>('/api/templates/:id', async (request, reply) => {
    const t = repo.getTemplate(request.params.id);
    if (!t) return reply.status(404).send({ error: 'Template not found' });
    return t;
  });

  app.post<{ Body: { name: string; description?: string; spec: string; parameters: string } }>('/api/templates', async (request, reply) => {
    const { name, description = '', spec, parameters } = request.body;
    const t = repo.createTemplate({ name, description, spec, parameters });
    return reply.status(201).send(t);
  });

  app.put<{ Params: { id: string }; Body: { name?: string; description?: string; spec?: string; parameters?: string } }>('/api/templates/:id', async (request, reply) => {
    const t = repo.updateTemplate(request.params.id, request.body);
    if (!t) return reply.status(404).send({ error: 'Template not found' });
    return t;
  });

  app.delete<{ Params: { id: string } }>('/api/templates/:id', async (request, reply) => {
    const ok = repo.deleteTemplate(request.params.id);
    if (!ok) return reply.status(404).send({ error: 'Template not found' });
    return { deleted: true };
  });
}
