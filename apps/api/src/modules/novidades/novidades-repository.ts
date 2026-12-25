import type { Queryable } from '../../db/queryable.js';
import {
  COLUNAS_RESUMO,
  montarFiltro,
  paraResumo,
  type EditalResumo,
  type LinhaEdital,
} from '../editais/busca/busca-repository.js';
import type { FiltrosBusca } from '../editais/busca/busca-schema.js';

/** Só interessam editais que ainda recebem proposta: o que fechou some das novidades. */
const ABERTO = 'situacao_id = 1 AND data_encerramento_proposta > now()';

/**
 * Grava os editais que casam com o perfil e ainda não estavam lá (o worker, a cada coleta).
 * Mesmo padrão dos alertas: INSERT ... SELECT, com a busca feita pelo próprio banco,
 * e a chave primária impedindo repetição. Devolve quantas novidades surgiram.
 */
export async function registrarNovidades(db: Queryable, perfilId: number, filtros: FiltrosBusca) {
  const { origem, where, params, param } = montarFiltro(filtros);
  const perfil = param(perfilId);
  const res = await db.query(
    `INSERT INTO perfil_editais (perfil_id, edital_id)
     SELECT ${perfil}, id FROM editais, ${origem} ${where}
     ON CONFLICT DO NOTHING`,
    params,
  );
  return res.rowCount ?? 0;
}

/**
 * Deixa as novidades do perfil iguais ao que os filtros dele encontram AGORA (a API, quando
 * o perfil é criado ou editado). Diferente do worker, também apaga: se o usuário trocou
 * "limpeza" por "pneus", os editais de limpeza não são mais novidade para ele.
 * O que continua casando mantém o visto_em: editar o perfil não faz tudo voltar a ser "novo".
 *
 * Um comando só, com CTEs que modificam dados: o DELETE e o INSERT enxergam a mesma
 * fotografia do banco e acontecem juntos (ou nenhum dos dois).
 */
export async function sincronizarNovidades(
  db: Queryable,
  perfilId: number,
  filtros: FiltrosBusca | null,
) {
  if (!filtros) {
    // Perfil sem termo de busca não casa com nada.
    await db.query('DELETE FROM perfil_editais WHERE perfil_id = $1', [perfilId]);
    return;
  }
  const { origem, where, params, param } = montarFiltro(filtros);
  const perfil = param(perfilId);
  await db.query(
    `WITH casam AS (SELECT id FROM editais, ${origem} ${where}),
          removidas AS (
            DELETE FROM perfil_editais
             WHERE perfil_id = ${perfil} AND edital_id NOT IN (SELECT id FROM casam)
          )
     INSERT INTO perfil_editais (perfil_id, edital_id)
     SELECT ${perfil}, id FROM casam
     ON CONFLICT DO NOTHING`,
    params,
  );
}

export interface ResumoNovidades {
  /** Editais diferentes ainda não vistos (um edital em dois perfis conta uma vez): o número do menu. */
  naoVistas: number;
  perfis: { id: number; nome: string; ativo: boolean; naoVistas: number; total: number }[];
}

// Toda consulta abaixo filtra por p.usuario_id: um usuário só enxerga e só marca as próprias.

export async function resumoNovidades(db: Queryable, usuarioId: number): Promise<ResumoNovidades> {
  const { rows } = await db.query<{
    id: string;
    nome: string;
    ativo: boolean;
    nao_vistas: string;
    total: string;
    nao_vistas_usuario: string;
  }>(
    `SELECT p.id, p.nome, p.ativo,
            count(e.id) FILTER (WHERE pe.visto_em IS NULL) AS nao_vistas,
            count(e.id) AS total,
            (SELECT count(DISTINCT pe2.edital_id)
               FROM perfil_editais pe2
               JOIN perfis p2 ON p2.id = pe2.perfil_id
               JOIN editais e2 ON e2.id = pe2.edital_id
              WHERE p2.usuario_id = $1 AND pe2.visto_em IS NULL
                AND e2.situacao_id = 1 AND e2.data_encerramento_proposta > now()
            ) AS nao_vistas_usuario
       FROM perfis p
       LEFT JOIN perfil_editais pe ON pe.perfil_id = p.id
       LEFT JOIN editais e ON e.id = pe.edital_id
                          AND e.situacao_id = 1 AND e.data_encerramento_proposta > now()
      WHERE p.usuario_id = $1
      GROUP BY p.id
      ORDER BY p.id`,
    [usuarioId],
  );
  return {
    naoVistas: rows[0] ? Number(rows[0].nao_vistas_usuario) : 0,
    perfis: rows.map((r) => ({
      id: Number(r.id),
      nome: r.nome,
      ativo: r.ativo,
      naoVistas: Number(r.nao_vistas),
      total: Number(r.total),
    })),
  };
}

export interface Novidade extends EditalResumo {
  /** true enquanto o usuário não abriu o edital. */
  novo: boolean;
  /** Quando o Radar encontrou o edital pela primeira vez (para este usuário). */
  encontradoEm: string;
  /** Os perfis do usuário com que o edital casou. */
  perfis: { id: number; nome: string }[];
}

export interface PaginaNovidades {
  itens: Novidade[];
  total: number;
  pagina: number;
  porPagina: number;
  totalPaginas: number;
}

/**
 * Novidades do usuário, uma linha por edital (mesmo que case com vários perfis).
 * Ordem: não vistos primeiro, depois os encontrados mais recentemente, depois o prazo mais curto.
 */
export async function listarNovidades(
  db: Queryable,
  usuarioId: number,
  opcoes: { perfilId?: number; pagina: number; porPagina: number },
): Promise<PaginaNovidades> {
  const params: unknown[] = [usuarioId];
  const param = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };
  const doPerfil = opcoes.perfilId ? `AND p.id = ${param(opcoes.perfilId)}` : '';
  const limite = param(opcoes.porPagina);
  const deslocamento = param((opcoes.pagina - 1) * opcoes.porPagina);

  const { rows } = await db.query<
    LinhaEdital & {
      novo: boolean;
      encontrado_em: Date;
      perfis: { id: number; nome: string }[];
      total: string;
    }
  >(
    `SELECT e.*, n.novo, n.encontrado_em, n.perfis, count(*) OVER () AS total
       FROM (SELECT pe.edital_id,
                    bool_or(pe.visto_em IS NULL) AS novo,
                    min(pe.encontrado_em) AS encontrado_em,
                    json_agg(json_build_object('id', p.id, 'nome', p.nome) ORDER BY p.id) AS perfis
               FROM perfil_editais pe
               JOIN perfis p ON p.id = pe.perfil_id
              WHERE p.usuario_id = $1 ${doPerfil}
              GROUP BY pe.edital_id) n
       JOIN LATERAL (SELECT ${COLUNAS_RESUMO} FROM editais
                      WHERE id = n.edital_id AND ${ABERTO}) e ON true
      ORDER BY n.novo DESC, n.encontrado_em DESC, e.data_encerramento_proposta ASC NULLS LAST, e.id
      LIMIT ${limite} OFFSET ${deslocamento}`,
    params,
  );

  const total = rows[0] ? Number(rows[0].total) : 0;
  return {
    itens: rows.map((r) => ({
      ...paraResumo(r),
      novo: r.novo,
      encontradoEm: r.encontrado_em.toISOString(),
      perfis: r.perfis.map((p) => ({ id: Number(p.id), nome: p.nome })),
    })),
    total,
    pagina: opcoes.pagina,
    porPagina: opcoes.porPagina,
    totalPaginas: Math.ceil(total / opcoes.porPagina),
  };
}

/**
 * Marca como visto. Com editalId: aquele edital, em todos os perfis do usuário.
 * Com perfilId: todas as novidades do perfil. Sem nenhum: todas as do usuário.
 * Devolve quantas linhas mudaram.
 */
export async function marcarVistas(
  db: Queryable,
  usuarioId: number,
  alvo: { editalId?: number; perfilId?: number },
) {
  const params: unknown[] = [usuarioId];
  const condicoes: string[] = [];
  if (alvo.editalId) {
    params.push(alvo.editalId);
    condicoes.push(`pe.edital_id = $${params.length}`);
  }
  if (alvo.perfilId) {
    params.push(alvo.perfilId);
    condicoes.push(`pe.perfil_id = $${params.length}`);
  }
  const res = await db.query(
    `UPDATE perfil_editais pe SET visto_em = now()
       FROM perfis p
      WHERE p.id = pe.perfil_id AND p.usuario_id = $1 AND pe.visto_em IS NULL
            ${condicoes.map((c) => `AND ${c}`).join(' ')}`,
    params,
  );
  return res.rowCount ?? 0;
}
