import type { Queryable } from '../../db/queryable.js';
import { obterCnaes, type Cnae } from '../cnaes/cnaes-repository.js';
import type { DadosPerfil } from './perfil-schema.js';

export interface Perfil extends Omit<DadosPerfil, 'cnaes'> {
  id: number;
  cnaes: Cnae[];
  criadoEm: string;
  atualizadoEm: string;
}

interface Linha {
  id: string;
  nome: string;
  palavras_chave: string[];
  cnaes: string[];
  ufs: string[];
  modalidades: number[];
  valor_minimo: number | null;
  valor_maximo: number | null;
  alerta_email: boolean;
  alerta_whatsapp: boolean;
  ativo: boolean;
  criado_em: Date;
  atualizado_em: Date;
}

const COLUNAS = `id, nome, palavras_chave, cnaes, ufs, modalidades,
  valor_minimo::float8 AS valor_minimo, valor_maximo::float8 AS valor_maximo,
  alerta_email, alerta_whatsapp, ativo, criado_em, atualizado_em`;

async function paraPerfis(db: Queryable, linhas: Linha[]): Promise<Perfil[]> {
  // Busca os detalhes de todos os CNAEs de uma vez (e não um SELECT por perfil).
  const detalhes = await obterCnaes(db, [...new Set(linhas.flatMap((l) => l.cnaes))]);
  const porCodigo = new Map(detalhes.map((c) => [c.codigo, c]));
  return linhas.map((l) => ({
    id: Number(l.id),
    nome: l.nome,
    palavrasChave: l.palavras_chave,
    cnaes: l.cnaes.flatMap((c) => porCodigo.get(c) ?? []),
    ufs: l.ufs as DadosPerfil['ufs'],
    modalidades: l.modalidades,
    valorMinimo: l.valor_minimo,
    valorMaximo: l.valor_maximo,
    alertaEmail: l.alerta_email,
    alertaWhatsapp: l.alerta_whatsapp,
    ativo: l.ativo,
    criadoEm: l.criado_em.toISOString(),
    atualizadoEm: l.atualizado_em.toISOString(),
  }));
}

const valores = (p: DadosPerfil) => [
  p.nome,
  p.palavrasChave,
  p.cnaes,
  p.ufs,
  p.modalidades,
  p.valorMinimo,
  p.valorMaximo,
  p.alertaEmail,
  p.alertaWhatsapp,
  p.ativo,
];

// Toda consulta filtra por usuario_id: é o que impede um usuário de ver ou
// alterar o perfil de outro, mesmo que ele adivinhe o id.

export async function listarPerfis(db: Queryable, usuarioId: number) {
  const { rows } = await db.query<Linha>(
    `SELECT ${COLUNAS} FROM perfis WHERE usuario_id = $1 ORDER BY id`,
    [usuarioId],
  );
  return paraPerfis(db, rows);
}

export async function contarPerfis(db: Queryable, usuarioId: number) {
  const { rows } = await db.query<{ total: string }>(
    'SELECT count(*) AS total FROM perfis WHERE usuario_id = $1',
    [usuarioId],
  );
  return Number(rows[0]!.total);
}

export async function criarPerfil(db: Queryable, usuarioId: number, p: DadosPerfil) {
  const { rows } = await db.query<Linha>(
    `INSERT INTO perfis (nome, palavras_chave, cnaes, ufs, modalidades, valor_minimo, valor_maximo,
                         alerta_email, alerta_whatsapp, ativo, usuario_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING ${COLUNAS}`,
    [...valores(p), usuarioId],
  );
  return (await paraPerfis(db, rows))[0]!;
}

export async function atualizarPerfil(
  db: Queryable,
  usuarioId: number,
  id: number,
  p: DadosPerfil,
) {
  const { rows } = await db.query<Linha>(
    `UPDATE perfis SET nome = $1, palavras_chave = $2, cnaes = $3, ufs = $4, modalidades = $5,
            valor_minimo = $6, valor_maximo = $7, alerta_email = $8, alerta_whatsapp = $9, ativo = $10,
            atualizado_em = now()
      WHERE id = $11 AND usuario_id = $12
     RETURNING ${COLUNAS}`,
    [...valores(p), id, usuarioId],
  );
  return rows.length ? (await paraPerfis(db, rows))[0]! : null;
}

export async function excluirPerfil(db: Queryable, usuarioId: number, id: number) {
  const { rowCount } = await db.query('DELETE FROM perfis WHERE id = $1 AND usuario_id = $2', [
    id,
    usuarioId,
  ]);
  return rowCount === 1;
}

export interface PerfilParaCasar {
  id: number;
  usuarioId: number;
  nome: string;
  palavrasChave: string[];
  ufs: DadosPerfil['ufs'];
  modalidades: number[];
  valorMinimo: number | null;
  valorMaximo: number | null;
  alertaEmail: boolean;
  sugestoesDosCnaes: string[];
}

/**
 * Perfis ativos de todos os usuários, já com as sugestões dos CNAEs (usadas se não houver
 * palavras-chave). É a entrada do casamento: das novidades no site e dos alertas por e-mail.
 */
export async function perfisAtivos(db: Queryable): Promise<PerfilParaCasar[]> {
  const { rows } = await db.query<{
    id: string;
    usuario_id: string;
    nome: string;
    palavras_chave: string[];
    ufs: DadosPerfil['ufs'];
    modalidades: number[];
    valor_minimo: number | null;
    valor_maximo: number | null;
    alerta_email: boolean;
    sugestoes: string[];
  }>(
    `SELECT p.id, p.usuario_id, p.nome, p.palavras_chave, p.ufs::text[] AS ufs, p.modalidades,
            p.valor_minimo::float8 AS valor_minimo, p.valor_maximo::float8 AS valor_maximo, p.alerta_email,
            coalesce((SELECT array_agg(sug.termo ORDER BY pc.ordem, sug.ordem)
                        FROM unnest(p.cnaes) WITH ORDINALITY AS pc(codigo, ordem)
                        JOIN cnaes c ON c.codigo = pc.codigo,
                             unnest(c.sugestoes) WITH ORDINALITY AS sug(termo, ordem)),
                     '{}') AS sugestoes
       FROM perfis p
      WHERE p.ativo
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
    alertaEmail: r.alerta_email,
    sugestoesDosCnaes: r.sugestoes,
  }));
}
