import { createHash, randomBytes } from 'node:crypto';
import type { Queryable } from '../../db/queryable.js';

export const DURACAO_SESSAO_DIAS = 30;

export interface UsuarioAutenticado {
  id: number;
  nome: string;
  email: string;
}

const hashDoToken = (token: string) => createHash('sha256').update(token).digest();

/** Cria a sessão e devolve o token. Ele só existe aqui e no cookie do navegador. */
export async function criarSessao(
  db: Queryable,
  usuarioId: number,
  userAgent?: string,
): Promise<string> {
  const token = randomBytes(32).toString('base64url'); // 256 bits: impossível de adivinhar
  await db.query(
    `INSERT INTO sessoes (token_hash, usuario_id, expira_em, user_agent)
     VALUES ($1, $2, now() + make_interval(days => $3), $4)`,
    [hashDoToken(token), usuarioId, DURACAO_SESSAO_DIAS, userAgent?.slice(0, 300) ?? null],
  );
  return token;
}

export async function usuarioDaSessao(
  db: Queryable,
  token: string,
): Promise<UsuarioAutenticado | null> {
  const { rows } = await db.query<{ id: string; nome: string; email: string }>(
    `SELECT u.id, u.nome, u.email
       FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
      WHERE s.token_hash = $1 AND s.expira_em > now()`,
    [hashDoToken(token)],
  );
  const u = rows[0];
  return u ? { id: Number(u.id), nome: u.nome, email: u.email } : null;
}

export async function encerrarSessao(db: Queryable, token: string): Promise<void> {
  await db.query('DELETE FROM sessoes WHERE token_hash = $1', [hashDoToken(token)]);
}
