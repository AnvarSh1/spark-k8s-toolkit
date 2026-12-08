import type { FastifyInstance } from 'fastify';
import type { Config } from '../config.js';

export function registerClusterRoutes(app: FastifyInstance, config: Config) {
  app.get('/api/cluster/nodes', async (_request, reply) => {
    try {
      const { listNodes } = await import('../k8s/client.js');
      const nodes = await listNodes(config);
      return nodes;
    } catch (err) {
      return reply.status(503).send({ error: 'Could not connect to cluster', details: String(err) });
    }
  });
}
