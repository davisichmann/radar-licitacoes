import { existsSync } from 'node:fs';

/**
 * Carrega o .env da raiz (se existir) e aponta DATABASE_URL para o banco de testes.
 * Assim os testes nunca mexem nos dados de desenvolvimento.
 * No CI não há .env: as variáveis vêm do workflow e o banco já é descartável.
 */
export function carregarEnvDeTeste() {
  const envFile = new URL('../../../../.env', import.meta.url);
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl)
    throw new Error('DATABASE_URL (ou TEST_DATABASE_URL) não definida para os testes');
  return databaseUrl;
}
