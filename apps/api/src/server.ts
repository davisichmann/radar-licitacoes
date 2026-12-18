import { loadEnv } from './config.js';
import { createDb } from './db/pool.js';
import { buildApp } from './app.js';

const env = loadEnv();
const db = createDb(env.DATABASE_URL);
const app = buildApp({
  db,
  logger: env.NODE_ENV !== 'test',
  cookieSeguro: env.NODE_ENV === 'production',
});

// Encerramento limpo: para de aceitar requisições, espera as em andamento
// terminarem e fecha as conexões com o banco.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close();
    await db.end();
    process.exit(0);
  });
}

await app.listen({ port: env.API_PORT, host: '0.0.0.0' });
