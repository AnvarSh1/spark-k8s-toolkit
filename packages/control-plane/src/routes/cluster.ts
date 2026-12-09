import type { FastifyInstance } from 'fastify';
import type { Config } from '../config.js';

export function registerClusterRoutes(app: FastifyInstance, config: Config) {
  app.get('/api/cluster/nodes', async (_request, reply) => {
    try {
      const { listNodes } = await import('../k8s/client.js');
      const nodes = await listNodes(config);
      return nodes;
    } catch (err: unknown) {
      const msg = String(err);
      if (msg.includes('Forbidden') || msg.includes('403')) {
        return reply.status(403).send({
          error: 'Node listing is not permitted. The control plane service account needs a ClusterRole with nodes get/list permissions. Enable rbac.clusterNodes in Helm values or grant the permission manually.',
        });
      }
      return reply.status(503).send({ error: 'Could not connect to cluster', details: msg });
    }
  });
}
