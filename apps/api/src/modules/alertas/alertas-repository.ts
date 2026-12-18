import type { Queryable } from '../../db/queryable.js';
import type { FiltrosBusca } from '../editais/busca/busca-schema.js';
import type { DadosPerfil } from '../perfis/perfil-schema.js';
import {
  COLUNAS_RESUMO,
  montarFiltro,
  paraResumo,
  type EditalResumo,
  type LinhaEdital,
} from '../editais/busca/busca-repository.js';

/** Depois de tantas tentativas sem conseguir enviar, o alerta é dado como falho. */
export const MAX_TENTATIVAS = 3;

export interface PerfilParaAlertar {
  id: number;
  usuarioId: number;
  nome: string;
  palavrasChave: string[];
  ufs: DadosPerfil['ufs'];
  modalidades: number[];
  valorMinimo: number | null;
  valorMaximo: number | null;
  sugestoesDosCnaes: string[];
}

/** Perfis que querem alerta por e-mail, já com as sugestões dos CNAEs (usadas se não houver palavras-chave). */
export async function perfisComAlertaPorEmail(db: Queryable): Promise<PerfilParaAlertar[]> {
  const { rows } = await db.query<{
    id: string;
    usuario_id: string;
    nome: string;
    palavras_chave: string[];
    ufs: DadosPerfil['ufs'];
    modalidades: number[];
    valor_minimo: number | null;
    valor_maximo: number | null;
    sugestoes: string[];
  }>(
    `SELECT p.id, p.usuario_id, p.nome, p.palavras_chave, p.ufs::text[] AS ufs, p.modalidades,
            p.valor_minimo::float8 AS valor_minimo, p.valor_maximo::float8 AS valor_maximo,
            coalesce((SELECT array_agg(sug.termo ORDER BY pc.ordem, sug.ordem)
                        FROM unnest(p.cnaes) WITH ORDINALITY AS pc(codigo, ordem)
                        JOIN cnaes c ON c.codigo = pc.codigo,
                             unnest(c.sugestoes) WITH ORDINALITY AS sug(termo, ordem)),
                     '{}') AS sugestoes
       FROM perfis p
      WHERE p.ativo AND p.alerta_email
      ORDER BY p.id`,
  );
  return rows.map((r) => ({
    id: Number(r.id),
    usuarioId: Number(r.usuario_id),
    nome: r.nome,
    palavrasChave: r.palavras_chave,
    ufs: r.ufs,
    modalidades: r.modalidades,
    valorMinimo: r.valor_minimo,
    valorMaximo: r.valor_maximo,
    sugestoesDosCnaes: r.sugestoes,
  }));
}

/**
 * Registra como "pendente" todo edital que casa com o perfil e ainda não foi avisado.
 * É um INSERT ... SELECT: o banco faz a busca e a gravação num passo só, sem trazer
 * os editais para o Node. O ON CONFLICT faz a deduplicação (constraint alertas_unico).
 * Devolve quantos alertas novos surgiram.
 */
export async function registrarAlertas(db: Queryable, perfilId: number, filtros: FiltrosBusca) {
  const { origem, where, params, param } = montarFiltro(filtros);
  const perfil = param(perfilId);
  const res = await db.query(
    `INSERT INTO alertas (perfil_id, edital_id, canal)
     SELECT ${perfil}, id, 'email' FROM editais, ${origem} ${where}
     ON CONFLICT ON CONSTRAINT alertas_unico DO NOTHING`,
    params,
  );
  return res.rowCount ?? 0;
}

/**
 * Pendentes que não fazem mais sentido viram "descartado": o edital fechou antes do envio,
 * ou o perfil foi pausado / teve o e-mail desligado.
 */
export async function descartarAlertasVencidos(db: Queryable) {
  const res = await db.query(
    `UPDATE alertas a SET status = 'descartado'
       FROM editais e, perfis p
      WHERE a.edital_id = e.id AND a.perfil_id = p.id
        AND a.status = 'pendente' AND a.canal = 'email'
        AND NOT (e.situacao_id = 1 AND e.data_encerramento_proposta > now()
                 AND p.ativo AND p.alerta_email)`,
  );
  return res.rowCount ?? 0;
}

export interface PerfilNoResumo {
  id: number;
  nome: string;
  editais: EditalResumo[];
}

export interface ResumoDoUsuario {
  usuario: { id: number; nome: string; email: string };
  perfis: PerfilNoResumo[];
  alertaIds: number[];
}

/** Alertas pendentes agrupados por usuário e perfil: cada usuário recebe um e-mail só. */
export async function pendentesPorUsuario(db: Queryable): Promise<ResumoDoUsuario[]> {
  const { rows } = await db.query<
    LinhaEdital & {
      alerta_id: string;
      usuario_id: string;
      usuario_nome: string;
      email: string;
      perfil_id: string;
      perfil_nome: string;
    }
  >(
    `SELECT a.id AS alerta_id, u.id AS usuario_id, u.nome AS usuario_nome, u.email,
            p.id AS perfil_id, p.nome AS perfil_nome, e.*
       FROM alertas a
       JOIN perfis p ON p.id = a.perfil_id
       JOIN usuarios u ON u.id = p.usuario_id
       JOIN LATERAL (SELECT ${COLUNAS_RESUMO} FROM editais WHERE id = a.edital_id) e ON true
      WHERE a.status = 'pendente' AND a.canal = 'email'
      ORDER BY u.id, p.id, e.data_encerramento_proposta, e.id`,
  );

  const porUsuario = new Map<string, ResumoDoUsuario>();
  for (const r of rows) {
    let resumo = porUsuario.get(r.usuario_id);
    if (!resumo) {
      resumo = {
        usuario: { id: Number(r.usuario_id), nome: r.usuario_nome, email: r.email },
        perfis: [],
        alertaIds: [],
      };
      porUsuario.set(r.usuario_id, resumo);
    }
    let perfil = resumo.perfis.at(-1);
    if (perfil?.id !== Number(r.perfil_id)) {
      perfil = { id: Number(r.perfil_id), nome: r.perfil_nome, editais: [] };
      resumo.perfis.push(perfil);
    }
    perfil.editais.push(paraResumo(r));
    resumo.alertaIds.push(Number(r.alerta_id));
  }
  return [...porUsuario.values()];
}

export async function marcarEnviados(db: Queryable, ids: number[]) {
  await db.query(
    `UPDATE alertas SET status = 'enviado', enviado_em = now(), tentativas = tentativas + 1, erro = NULL
      WHERE id = ANY($1::bigint[])`,
    [ids],
  );
}

/** Conta a tentativa. Continua pendente (tenta de novo amanhã) até MAX_TENTATIVAS. */
export async function registrarFalha(db: Queryable, ids: number[], erro: string) {
  await db.query(
    `UPDATE alertas
        SET tentativas = tentativas + 1, erro = $2,
            status = CASE WHEN tentativas + 1 >= $3 THEN 'falhou' ELSE 'pendente' END
      WHERE id = ANY($1::bigint[])`,
    [ids, erro.slice(0, 500), MAX_TENTATIVAS],
  );
}
