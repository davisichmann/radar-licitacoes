import type { Queryable } from '../../db/queryable.js';
import { formatarCnae } from './sugestoes.js';

export interface Cnae {
  codigo: string;
  codigoFormatado: string;
  descricao: string;
  sugestoes: string[];
}

interface Linha {
  codigo: string;
  descricao: string;
  sugestoes: string[];
}

const paraCnae = (l: Linha): Cnae => ({
  codigo: l.codigo,
  codigoFormatado: formatarCnae(l.codigo),
  descricao: l.descricao,
  sugestoes: l.sugestoes,
});

/** Busca por código ("4751", "4751-2/01") ou por texto ("informática"). */
export async function buscarCnaes(db: Queryable, termo: string, limite = 15): Promise<Cnae[]> {
  const digitos = termo.replace(/\D/g, '');
  const ehCodigo = digitos.length >= 2 && !/[a-zà-ÿ]/i.test(termo);

  const { rows } = ehCodigo
    ? await db.query<Linha>(
        `SELECT codigo, descricao, sugestoes FROM cnaes WHERE codigo LIKE $1 || '%' ORDER BY codigo LIMIT $2`,
        [digitos, limite],
      )
    : await db.query<Linha>(
        `SELECT codigo, descricao, sugestoes
           FROM cnaes, websearch_to_tsquery('pt_br_unaccent', $1) AS consulta
          WHERE busca @@ consulta
          ORDER BY ts_rank_cd(busca, consulta) DESC, codigo
          LIMIT $2`,
        [termo, limite],
      );
  return rows.map(paraCnae);
}

/** Dos códigos informados, devolve os que não existem (para validar o perfil). */
export async function cnaesInexistentes(db: Queryable, codigos: string[]): Promise<string[]> {
  if (!codigos.length) return [];
  const { rows } = await db.query<{ codigo: string }>(
    'SELECT codigo FROM cnaes WHERE codigo = ANY($1::bpchar[])',
    [codigos],
  );
  const existentes = new Set(rows.map((r) => r.codigo));
  return codigos.filter((c) => !existentes.has(c));
}

export async function obterCnaes(db: Queryable, codigos: string[]): Promise<Cnae[]> {
  if (!codigos.length) return [];
  const { rows } = await db.query<Linha>(
    'SELECT codigo, descricao, sugestoes FROM cnaes WHERE codigo = ANY($1::bpchar[]) ORDER BY codigo',
    [codigos],
  );
  return rows.map(paraCnae);
}

export async function salvarCnae(
  db: Queryable,
  cnae: { codigo: string; descricao: string; atividades: string[]; sugestoes: string[] },
) {
  await db.query(
    `INSERT INTO cnaes (codigo, descricao, atividades, sugestoes) VALUES ($1, $2, $3, $4)
     ON CONFLICT (codigo) DO UPDATE SET
       descricao = EXCLUDED.descricao, atividades = EXCLUDED.atividades, sugestoes = EXCLUDED.sugestoes`,
    [cnae.codigo, cnae.descricao, cnae.atividades, cnae.sugestoes],
  );
}
