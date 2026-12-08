import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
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
import { registerSparkUiProxy } from './routes/spark-ui-proxy.js';
import { registerSecurityMiddleware } from './middleware/security.js';

export async function createServer(): Promise<{ app: FastifyInstance; config: Config; db: Db; repo: Repo; tracker: RunTracker }> {
  const config = loadConfig();
  const db = createDb(config.dbPath);
  const repo = new Repo(db);

  const app = Fastify({ logger: true });

  if (process.env.NODE_ENV !== 'production') {
    await app.register(cors, {
      origin: (origin, cb) => {
        if (!origin || /^https?:\/\/localhost(:\d+)?$/.test(origin)) {
          cb(null, true);
        } else {
          cb(new Error('Not allowed'), false);
        }
      },
    });
  }

  registerSecurityMiddleware(app, config);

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
  registerSparkUiProxy(app, repo, config);

  const __dirname = dirname(fileURLToPath(import.meta.url));
  const consoleDist = [
    resolve(__dirname, '../../console/dist'),
    resolve(__dirname, '../console-dist'),
  ].find(p => existsSync(p));
  if (consoleDist) {
    await app.register(fastifyStatic, { root: consoleDist, prefix: '/' });
    app.setNotFoundHandler((_, reply) => reply.sendFile('index.html'));
  }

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
