import type { Queryable } from '../../../db/queryable.js';
import type { FiltrosBusca } from './busca-schema.js';

export interface EditalResumo {
  id: number;
  numeroControlePncp: string;
  objeto: string;
  orgao: { cnpj: string; razaoSocial: string };
  uf: string;
  municipio: string | null;
  modalidade: { id: number; nome: string };
  situacao: string;
  valorEstimado: number | null;
  srp: boolean;
  dataPublicacao: string;
  dataAberturaProposta: string | null;
  dataEncerramentoProposta: string | null;
  linkPncp: string;
}

export interface EditalDetalhe extends EditalResumo {
  informacaoComplementar: string | null;
  unidade: string | null;
  linkSistemaOrigem: string | null;
  dataAtualizacaoPncp: string;
}

export interface ResultadoBusca {
  itens: EditalResumo[];
  total: number;
  pagina: number;
  porPagina: number;
  totalPaginas: number;
}

export const COLUNAS_RESUMO = `
  id, numero_controle_pncp, objeto, orgao_cnpj, orgao_razao_social, ano_compra,
  sequencial_compra, uf, municipio_nome, modalidade_id, modalidade_nome, situacao_nome,
  valor_estimado::float8 AS valor_estimado, srp, data_publicacao, data_abertura_proposta,
  data_encerramento_proposta`;

// Sempre termina com "id": se dois editais empatam no critério, a ordem entre eles
// fica fixa. Sem isso, um mesmo edital pode aparecer em duas páginas (ou em nenhuma).
const ORDENACAO: Record<FiltrosBusca['ordenar'], string> = {
  relevancia: 'ts_rank_cd(busca, consulta) DESC, data_encerramento_proposta ASC NULLS LAST, id',
  prazo: 'data_encerramento_proposta ASC NULLS LAST, id',
  publicacao: 'data_publicacao DESC, id DESC',
  valor: 'valor_estimado DESC NULLS LAST, id',
};

/**
 * Monta o filtro da busca em SQL. Exportado à parte porque os alertas usam exatamente
 * as mesmas condições (mesma regra, mesmo resultado que a busca e a prévia).
 *
 * Montagem dinâmica e SEGURA: o texto do usuário nunca entra na string do SQL,
 * só nos parâmetros ($1, $2...). Isso impede SQL injection.
 */
export function montarFiltro(
  f: Omit<FiltrosBusca, 'pagina' | 'porPagina' | 'ordenar'>,
  params: unknown[] = [],
) {
  const param = (valor: unknown) => {
    params.push(valor);
    return `$${params.length}`;
  };
  const condicoes: string[] = [];

  // A consulta entra como subselect no FROM para ser calculada uma vez só e poder ser
  // usada no WHERE e no ORDER BY pelo nome "consulta".
  // websearch_to_tsquery entende a sintaxe que as pessoas já usam no Google:
  // "frase exata", -excluir, palavra OR outra.
  const consulta = f.q ? `websearch_to_tsquery('pt_br_unaccent', ${param(f.q)})` : `NULL::tsquery`;
  if (f.q) condicoes.push('busca @@ consulta');

  if (f.uf) condicoes.push(`uf = ANY(${param(f.uf)}::bpchar[])`);
  if (f.modalidade) condicoes.push(`modalidade_id = ANY(${param(f.modalidade)}::smallint[])`);

  const faixa: string[] = [];
  if (f.valorMin !== undefined) faixa.push(`valor_estimado >= ${param(f.valorMin)}`);
  if (f.valorMax !== undefined) faixa.push(`valor_estimado <= ${param(f.valorMax)}`);
  if (faixa.length) {
    const dentroDaFaixa = faixa.join(' AND ');
    condicoes.push(
      f.incluirSemValor ? `(valor_estimado IS NULL OR (${dentroDaFaixa}))` : `(${dentroDaFaixa})`,
    );
  }

  if (f.abertos) condicoes.push(`situacao_id = 1 AND data_encerramento_proposta > now()`);

  return {
    /** Vai no FROM: "FROM editais, ${origem}" deixa a consulta disponível pelo nome. */
    origem: `(SELECT ${consulta} AS consulta) AS c`,
    where: condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : '',
    params,
    param,
  };
}

export async function buscarEditais(db: Queryable, f: FiltrosBusca): Promise<ResultadoBusca> {
  const { origem, where, params, param } = montarFiltro(f);
  const limite = param(f.porPagina);
  const deslocamento = param((f.pagina - 1) * f.porPagina);

  // count(*) OVER () é uma "window function": conta o total de linhas que passaram
  // pelo filtro, antes do LIMIT, e repete o número em cada linha. Uma consulta só
  // devolve a página e o total.
  const { rows } = await db.query<LinhaEdital & { total: string }>(
    `SELECT ${COLUNAS_RESUMO}, count(*) OVER () AS total
       FROM editais, ${origem}
       ${where}
      ORDER BY ${ORDENACAO[f.ordenar]}
      LIMIT ${limite} OFFSET ${deslocamento}`,
    params,
  );

  let total = rows[0] ? Number(rows[0].total) : 0;
  if (!rows.length && f.pagina > 1) {
    // Página além do fim: não veio linha para carregar o total, então contamos à parte.
    const contagem = await db.query<{ total: string }>(
      `SELECT count(*) AS total FROM editais, ${origem} ${where}`,
      params.slice(0, -2),
    );
    total = Number(contagem.rows[0]!.total);
  }

  return {
    itens: rows.map(paraResumo),
    total,
    pagina: f.pagina,
    porPagina: f.porPagina,
    totalPaginas: Math.ceil(total / f.porPagina),
  };
}

export async function buscarEditalPorId(db: Queryable, id: number): Promise<EditalDetalhe | null> {
  const { rows } = await db.query<LinhaEdital & LinhaDetalhe>(
    `SELECT ${COLUNAS_RESUMO}, informacao_complementar, unidade_nome, link_sistema_origem,
            data_atualizacao_pncp
       FROM editais WHERE id = $1`,
    [id],
  );
  const linha = rows[0];
  if (!linha) return null;
  return {
    ...paraResumo(linha),
    informacaoComplementar: linha.informacao_complementar,
    unidade: linha.unidade_nome,
    linkSistemaOrigem: linha.link_sistema_origem,
    dataAtualizacaoPncp: linha.data_atualizacao_pncp.toISOString(),
  };
}

export interface LinhaEdital {
  id: string; // bigint chega como string: pode passar do limite seguro de number em JS
  numero_controle_pncp: string;
  objeto: string;
  orgao_cnpj: string;
  orgao_razao_social: string;
  ano_compra: number;
  sequencial_compra: number;
  uf: string;
  municipio_nome: string | null;
  modalidade_id: number;
  modalidade_nome: string;
  situacao_nome: string;
  valor_estimado: number | null;
  srp: boolean;
  data_publicacao: Date;
  data_abertura_proposta: Date | null;
  data_encerramento_proposta: Date | null;
}

interface LinhaDetalhe {
  informacao_complementar: string | null;
  unidade_nome: string | null;
  link_sistema_origem: string | null;
  data_atualizacao_pncp: Date;
}

export function paraResumo(l: LinhaEdital): EditalResumo {
  return {
    id: Number(l.id),
    numeroControlePncp: l.numero_controle_pncp,
    objeto: l.objeto,
    orgao: { cnpj: l.orgao_cnpj, razaoSocial: l.orgao_razao_social },
    uf: l.uf,
    municipio: l.municipio_nome,
    modalidade: { id: l.modalidade_id, nome: l.modalidade_nome },
    situacao: l.situacao_nome,
    valorEstimado: l.valor_estimado,
    srp: l.srp,
    dataPublicacao: l.data_publicacao.toISOString(),
    dataAberturaProposta: l.data_abertura_proposta?.toISOString() ?? null,
    dataEncerramentoProposta: l.data_encerramento_proposta?.toISOString() ?? null,
    linkPncp: `https://pncp.gov.br/app/editais/${l.orgao_cnpj}/${l.ano_compra}/${l.sequencial_compra}`,
  };
}
