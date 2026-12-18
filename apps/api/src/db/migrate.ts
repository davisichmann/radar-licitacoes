import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';
import { loadEnv } from '../config.js';

// Uso: npm run db:migrate            -> aplica todas as migrações pendentes
//      npm run db:migrate -- down    -> desfaz a última migração
const direction = process.argv[2] === 'down' ? 'down' : 'up';
const { DATABASE_URL } = loadEnv();

await runner({
  databaseUrl: DATABASE_URL,
  dir: fileURLToPath(new URL('../../migrations', import.meta.url)),
  migrationsTable: 'pgmigrations',
  direction,
  count: direction === 'down' ? 1 : Infinity,
  singleTransaction: true,
});
