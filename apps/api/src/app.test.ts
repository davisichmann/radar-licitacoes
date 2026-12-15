import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { loadEnv } from './config.js';
import { createDb, type Db } from './db/pool.js';

describe('GET /health', () => {
  it('responde ok quando o banco está acessível', async () => {
    const app = buildApp({ db: createDb(loadEnv().DATABASE_URL) });
    afterAll(() => app.close());

    const res = await app.inject({ method: 'GET', url: '/health' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', db: 'up' });
  });

  it('responde 503 quando o banco falha', async () => {
    const brokenDb = {
      query: async () => {
        throw new Error('connection refused');
      },
      end: async () => {},
    } as unknown as Db;
    const app = buildApp({ db: brokenDb });

    const res = await app.inject({ method: 'GET', url: '/health' });

    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ status: 'degraded', db: 'down' });
    await app.close();
  });
});
