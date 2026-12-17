import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { loadEnv } from './config.js';
import { createDb } from './db/pool.js';
import type { Queryable } from './db/queryable.js';

describe('GET /health', () => {
  it('responde ok quando o banco está acessível', async () => {
    const db = createDb(loadEnv().DATABASE_URL);
    const app = buildApp({ db });
    afterAll(async () => {
      await app.close();
      await db.end();
    });

    const res = await app.inject({ method: 'GET', url: '/health' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', db: 'up' });
  });

  it('responde 503 quando o banco falha', async () => {
    const bancoQuebrado: Queryable = {
      query: async () => {
        throw new Error('connection refused');
      },
    };
    const app = buildApp({ db: bancoQuebrado });

    const res = await app.inject({ method: 'GET', url: '/health' });

    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ status: 'degraded', db: 'down' });
    await app.close();
  });
});

describe('erros inesperados', () => {
  it('não vazam detalhes internos para o cliente', async () => {
    const bancoQuebrado: Queryable = {
      query: async () => {
        throw new Error('syntax error at or near "NULL"');
      },
    };
    const app = buildApp({ db: bancoQuebrado });

    const res = await app.inject({ method: 'GET', url: '/editais' });

    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({
      erro: 'erro_interno',
      mensagem: 'Erro interno. Tente novamente.',
    });
    expect(res.body).not.toContain('syntax');
    await app.close();
  });
});
