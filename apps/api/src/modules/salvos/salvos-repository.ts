import type { Queryable } from '../../db/queryable.js';
import {
  COLUNAS_RESUMO,
  paraResumo,
  type EditalResumo,
  type LinhaEdital,
} from '../editais/busca/busca-repository.js';

/** Limite por conta: a lista é carregada inteira, sem paginação. */
export const MAX_SALVOS = 300;

export interface EditalSalvo extends EditalResumo {
  salvoEm: string;
  /** Ainda dá para mandar proposta? (situação "divulgada" e prazo no futuro) */
  recebendoPropostas: boolean;
}

// Toda consulta filtra por usuario_id: cada um só vê e só mexe nos próprios.

/**
 * Todos os salvos do usuário. Primeiro os que ainda recebem proposta, do prazo mais
 * curto ao mais longo (é a ordem de trabalho); depois os encerrados, do mais recente.
 */
export async function listarSalvos(db: Queryable, usuarioId: number): Promise<EditalSalvo[]> {
  const { rows } = await db.query<LinhaEdital & { salvo_em: Date; recebendo: boolean }>(
    `SELECT e.*, s.salvo_em
       FROM editais_salvos s
       JOIN LATERAL (
         SELECT ${COLUNAS_RESUMO},
                (situacao_id = 1 AND data_encerramento_proposta > now()) AS recebendo
           FROM editais WHERE id = s.edital_id
       ) e ON true
      WHERE s.usuario_id = $1
      ORDER BY e.recebendo DESC,
               CASE WHEN e.recebendo THEN e.data_encerramento_proposta END ASC,
               e.data_encerramento_proposta DESC NULLS LAST,
               e.id`,
    [usuarioId],
  );
  return rows.map((r) => ({
    ...paraResumo(r),
    salvoEm: r.salvo_em.toISOString(),
    recebendoPropostas: r.recebendo,
  }));
}

export type ResultadoSalvar = 'salvo' | 'edital_inexistente' | 'limite';

/**
 * Salva (idempotente: salvar de novo não muda nada nem dá erro).
 * Uma consulta confere tudo antes (o edital existe? já está salvo? passou do limite?).
 * Dois cliques simultâneos podem, no máximo, passar o limite em um: aceitável para
 * um limite que só existe para a lista não crescer sem fim.
 */
export async function salvarEdital(
  db: Queryable,
  usuarioId: number,
  editalId: number,
): Promise<ResultadoSalvar> {
  const { rows } = await db.query<{ existe: boolean; ja_salvo: boolean; total: string }>(
    `SELECT EXISTS (SELECT 1 FROM editais WHERE id = $2) AS existe,
            EXISTS (SELECT 1 FROM editais_salvos WHERE usuario_id = $1 AND edital_id = $2) AS ja_salvo,
            (SELECT count(*) FROM editais_salvos WHERE usuario_id = $1) AS total`,
    [usuarioId, editalId],
  );
  const { existe, ja_salvo, total } = rows[0]!;
  if (!existe) return 'edital_inexistente';
  if (ja_salvo) return 'salvo';
  if (Number(total) >= MAX_SALVOS) return 'limite';
  await db.query(
    `INSERT INTO editais_salvos (usuario_id, edital_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [usuarioId, editalId],
  );
  return 'salvo';
}

/** Remove (idempotente: remover o que não está salvo também "dá certo"). */
export async function removerSalvo(db: Queryable, usuarioId: number, editalId: number) {
  await db.query('DELETE FROM editais_salvos WHERE usuario_id = $1 AND edital_id = $2', [
    usuarioId,
    editalId,
  ]);
}

/** Tira de uma vez os que não recebem mais proposta. Devolve quantos saíram. */
export async function removerEncerrados(db: Queryable, usuarioId: number) {
  const res = await db.query(
    `DELETE FROM editais_salvos s
      USING editais e
      WHERE s.edital_id = e.id AND s.usuario_id = $1
        AND NOT (e.situacao_id = 1 AND e.data_encerramento_proposta > now())`,
    [usuarioId],
  );
  return res.rowCount ?? 0;
}
