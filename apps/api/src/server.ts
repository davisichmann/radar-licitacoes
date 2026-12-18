import { loadEnv } from './config.js';
import { createDb } from './db/pool.js';
import { buildApp } from './app.js';

const env = loadEnv();
const app = buildApp({ db: createDb(env.DATABASE_URL), logger: env.NODE_ENV !== 'test' });

// Encerramento limpo: fecha conexões com o banco quando o processo recebe sinal de parada.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close();
    process.exit(0);
  });
}

await app.listen({ port: env.API_PORT, host: '0.0.0.0' });
