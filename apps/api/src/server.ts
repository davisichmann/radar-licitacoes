import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadEnv } from './config.js';
import { createDb } from './db/pool.js';
import { buildApp } from './app.js';

const env = loadEnv();
const db = createDb(env.DATABASE_URL);
const producao = env.NODE_ENV === 'production';

// Em produção a mesma porta serve o site (apps/web/dist) e a API (/api/*).
// O caminho é relativo a este arquivo: funciona igual em dist/server.js e na imagem Docker.
const pastaWeb = fileURLToPath(new URL('../../web/dist', import.meta.url));

const app = buildApp({
  db,
  logger: env.NODE_ENV !== 'test',
  cookieSeguro: producao,
  atrasDeProxy: producao,
  segredo: env.SEGREDO,
  // /api em dev também: o Vite repassa /api/* para cá sem mexer no caminho.
  prefixo: '/api',
  pastaWeb: producao && existsSync(pastaWeb) ? pastaWeb : undefined,
});

// Encerramento limpo: para de aceitar requisições, espera as em andamento
// terminarem e fecha as conexões com o banco. A plataforma manda SIGTERM a cada deploy.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close();
    await db.end();
    process.exit(0);
  });
}

await app.listen({ port: env.API_PORT, host: '0.0.0.0' });
