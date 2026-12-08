import Fastify from 'fastify';
import cors from '@fastify/cors';
import { loadConfig, BRAND } from './config.js';
import { createDb, type Db } from './db/database.js';
import { Repo } from './db/repo.js';
import type { Config } from './config.js';
import type { FastifyInstance } from 'fastify';
import { registerJobRoutes } from './routes/jobs.js';
import { registerTemplateRoutes } from './routes/templates.js';
import { registerScheduleRoutes } from './routes/schedules.js';
import { registerClusterRoutes } from './routes/cluster.js';
import { registerValidateRoute } from './routes/validate.js';
import { RunTracker } from './jobs/tracker.js';
import { registerRunStatusRoute } from './routes/run-status.js';

export async function createServer(): Promise<{ app: FastifyInstance; config: Config; db: Db; repo: Repo; tracker: RunTracker }> {
  const config = loadConfig();
  const db = createDb(config.dbPath);
  const repo = new Repo(db);

  const app = Fastify({ logger: true });

  await app.register(cors, { origin: true });

  app.get('/api/health', async () => ({
    status: 'ok',
    name: BRAND.name,
    version: '0.1.0',
  }));

  registerJobRoutes(app, repo, config);
  registerTemplateRoutes(app, repo);
  registerScheduleRoutes(app, repo);
  registerClusterRoutes(app, config);
  registerValidateRoute(app);

  const tracker = new RunTracker(config, repo);
  registerRunStatusRoute(app, repo, tracker);

  return { app, config, db, repo, tracker };
}

async function main() {
  const { app, config, tracker } = await createServer();

  try {
    tracker.start();
    await app.listen({ port: config.port, host: config.host });
    console.log(`${BRAND.name} control plane listening on http://${config.host}:${config.port}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main();
