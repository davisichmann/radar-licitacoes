import Fastify from 'fastify';
import type { Db } from './db/pool.js';

interface AppDeps {
  db: Db;
  logger?: boolean;
}

// A app é montada numa função (sem chamar listen) para que os testes consigam
// criá-la e fazer requisições em memória com app.inject().
export function buildApp({ db, logger = false }: AppDeps) {
  const app = Fastify({ logger });

  app.get('/health', async (_req, reply) => {
    try {
      await db.query('SELECT 1');
      return { status: 'ok', db: 'up' };
    } catch (err) {
      app.log.error(err, 'health check: banco indisponível');
      return reply.code(503).send({ status: 'degraded', db: 'down' });
    }
  });

  app.addHook('onClose', async () => {
    await db.end();
  });

  return app;
}
