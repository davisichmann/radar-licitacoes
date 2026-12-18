import { dataHoraBrasiliaParaIso } from '../../lib/datas.js';
import type { Contratacao } from './pncp/contratacao-schema.js';

/** Uma linha da tabela editais, pronta para gravar. */
export interface EditalParaGravar {
  numeroControlePncp: string;
  orgaoCnpj: string;
  orgaoRazaoSocial: string;
  orgaoEsfera: string | null;
  anoCompra: number;
  sequencialCompra: number;
  unidadeNome: string | null;
  uf: string;
  municipioNome: string | null;
  municipioIbge: string | null;
  modalidadeId: number;
  modalidadeNome: string;
  situacaoId: number;
  situacaoNome: string;
  objeto: string;
  informacaoComplementar: string | null;
  valorEstimado: number | null;
  srp: boolean;
  dataPublicacao: string;
  dataAberturaProposta: string | null;
  dataEncerramentoProposta: string | null;
  dataAtualizacaoPncp: string;
  linkSistemaOrigem: string | null;
  payload: unknown;
}

/**
 * Traduz o formato do PNCP para o nosso. Função pura: mesma entrada, mesma saída,
 * sem banco nem rede. É o tipo de código mais fácil de testar.
 */
export function mapearContratacao(c: Contratacao, payloadOriginal: unknown): EditalParaGravar {
  const iso = (valor: string | null | undefined) => (valor ? dataHoraBrasiliaParaIso(valor) : null);

  return {
    numeroControlePncp: c.numeroControlePNCP,
    orgaoCnpj: c.orgaoEntidade.cnpj,
    orgaoRazaoSocial: c.orgaoEntidade.razaoSocial.trim(),
    orgaoEsfera: c.orgaoEntidade.esferaId?.slice(0, 1) ?? null,
    anoCompra: c.anoCompra,
    sequencialCompra: c.sequencialCompra,
    unidadeNome: vazioParaNull(c.unidadeOrgao.nomeUnidade),
    uf: c.unidadeOrgao.ufSigla.toUpperCase(),
    municipioNome: vazioParaNull(c.unidadeOrgao.municipioNome),
    municipioIbge: /^\d{7}$/.test(c.unidadeOrgao.codigoIbge ?? '')
      ? c.unidadeOrgao.codigoIbge!
      : null,
    modalidadeId: c.modalidadeId,
    modalidadeNome: c.modalidadeNome,
    situacaoId: c.situacaoCompraId,
    situacaoNome: c.situacaoCompraNome,
    objeto: c.objetoCompra.trim(),
    informacaoComplementar: vazioParaNull(c.informacaoComplementar),
    // 0 significa "não informado" (orçamento sigiloso), não uma compra de graça.
    valorEstimado: c.valorTotalEstimado ? c.valorTotalEstimado : null,
    srp: c.srp ?? false,
    dataPublicacao: dataHoraBrasiliaParaIso(c.dataPublicacaoPncp),
    dataAberturaProposta: iso(c.dataAberturaProposta),
    dataEncerramentoProposta: iso(c.dataEncerramentoProposta),
    // A "global" muda também quando itens ou arquivos do edital mudam.
    dataAtualizacaoPncp: dataHoraBrasiliaParaIso(c.dataAtualizacaoGlobal ?? c.dataAtualizacao),
    linkSistemaOrigem: vazioParaNull(c.linkSistemaOrigem),
    payload: payloadOriginal,
  };
}

function vazioParaNull(valor: string | null | undefined): string | null {
  const limpo = valor?.trim();
  return limpo ? limpo : null;
}
