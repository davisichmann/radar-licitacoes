import type pg from 'pg';

/** Chaves das travas: números fixos, um por tarefa. */
export const TRAVAS = { alertas: 5_001 } as const;

/**
 * Roda `tarefa` só se ninguém mais estiver rodando a mesma coisa, em qualquer processo
 * ou servidor. Usa um "advisory lock" do Postgres: uma trava que existe só pelo número,
 * vale enquanto a conexão estiver aberta e é solta sozinha se o processo morrer.
 *
 * A trava pertence a UMA conexão, por isso pegamos um client do pool e a tarefa
 * usa esse mesmo client. Devolve null se outro processo já estava rodando.
 */
export async function comTrava<T>(
  pool: pg.Pool,
  chave: number,
  tarefa: (client: pg.PoolClient) => Promise<T>,
): Promise<T | null> {
  const client = await pool.connect();
  try {
    const { rows } = await client.query<{ ok: boolean }>('SELECT pg_try_advisory_lock($1) AS ok', [
      chave,
    ]);
    if (!rows[0]?.ok) return null;
    try {
      return await tarefa(client);
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [chave]);
    }
  } finally {
    client.release();
  }
}
