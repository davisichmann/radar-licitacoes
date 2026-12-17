import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest';
import { buildApp } from '../app.js';
import { loadEnv } from '../config.js';

/**
 * Monta a app com um único cliente do banco, e cada teste roda numa transação
 * desfeita no final. Use no topo de um arquivo de teste.
 */
export function usarAppDeTeste(opcoes: { limiteTentativas?: number } = {}) {
  const client = new pg.Client({ connectionString: loadEnv().DATABASE_URL });
  const app = buildApp({ db: client, limiteTentativas: opcoes.limiteTentativas ?? 1000 });

  beforeAll(() => client.connect());
  afterAll(async () => {
    await app.close();
    await client.end();
  });
  beforeEach(() => client.query('BEGIN'));
  afterEach(() => client.query('ROLLBACK'));

  /** Cria uma conta e devolve o cabeçalho de cookie da sessão. */
  async function cadastrar(email = 'ana@exemplo.com', senha = 'senha-segura-123') {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/cadastro',
      payload: { nome: 'Ana', email, senha },
    });
    if (res.statusCode !== 201) throw new Error(`cadastro falhou: ${res.body}`);
    const cookie = res.cookies.find((c) => c.name === 'radar_sessao')!;
    return { cookie: `${cookie.name}=${cookie.value}`, usuario: res.json() as { id: number } };
  }

  return { app, client, cadastrar };
}
