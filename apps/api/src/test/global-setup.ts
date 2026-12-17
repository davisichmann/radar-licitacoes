import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';
import pg from 'pg';
import { carregarEnvDeTeste } from './env.js';

// Roda uma vez antes de todos os testes: garante que o banco de testes existe
// e está com o schema atualizado.
export default async function setup() {
  const databaseUrl = carregarEnvDeTeste();
  await criarBancoSeNaoExistir(databaseUrl);

  await runner({
    databaseUrl,
    dir: fileURLToPath(new URL('../../migrations', import.meta.url)),
    migrationsTable: 'pgmigrations',
    direction: 'up',
    log: () => {},
  });
}

async function criarBancoSeNaoExistir(databaseUrl: string) {
  const url = new URL(databaseUrl);
  const nome = url.pathname.slice(1);
  url.pathname = '/postgres'; // banco padrão de manutenção, sempre existe
  const admin = new pg.Client({ connectionString: url.toString() });
  await admin.connect();
  try {
    const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [nome]);
    if (!rowCount) await admin.query(`CREATE DATABASE "${nome.replaceAll('"', '""')}"`);
  } finally {
    await admin.end();
  }
}
