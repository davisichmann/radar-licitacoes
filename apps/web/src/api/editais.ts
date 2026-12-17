// Tipos e chamadas da API de editais. Espelham o que o back devolve em GET /editais.
// Se o contrato mudar no back, é aqui que o TypeScript vai acusar no front.
import { requisitar } from './cliente';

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

export interface PaginaEditais {
  itens: EditalResumo[];
  total: number;
  pagina: number;
  porPagina: number;
  totalPaginas: number;
}

export type Ordenacao = 'relevancia' | 'prazo' | 'publicacao' | 'valor';

export interface Filtros {
  q?: string;
  uf?: string[];
  modalidade?: number[];
  valorMin?: number;
  valorMax?: number;
  ordenar?: Ordenacao;
}

/** Converte os filtros em query string, omitindo o que está vazio. */
export function paraQueryString(filtros: Filtros, pagina = 1, porPagina = 20): string {
  const p = new URLSearchParams();
  if (filtros.q) p.set('q', filtros.q);
  if (filtros.uf?.length) p.set('uf', filtros.uf.join(','));
  if (filtros.modalidade?.length) p.set('modalidade', filtros.modalidade.join(','));
  if (filtros.valorMin !== undefined) p.set('valorMin', String(filtros.valorMin));
  if (filtros.valorMax !== undefined) p.set('valorMax', String(filtros.valorMax));
  if (filtros.ordenar) p.set('ordenar', filtros.ordenar);
  p.set('pagina', String(pagina));
  p.set('porPagina', String(porPagina));
  return p.toString();
}

export function buscarEditais(filtros: Filtros, pagina: number, signal?: AbortSignal) {
  return requisitar<PaginaEditais>(`/editais?${paraQueryString(filtros, pagina)}`, { signal });
}

export function buscarEdital(id: number, signal?: AbortSignal) {
  return requisitar<EditalDetalhe>(`/editais/${id}`, { signal });
}

export const MODALIDADES = [
  { id: 6, nome: 'Pregão eletrônico' },
  { id: 8, nome: 'Dispensa' },
  { id: 4, nome: 'Concorrência eletrônica' },
  { id: 7, nome: 'Pregão presencial' },
  { id: 5, nome: 'Concorrência presencial' },
  { id: 12, nome: 'Credenciamento' },
] as const;

export const UFS = [
  'AC',
  'AL',
  'AM',
  'AP',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MG',
  'MS',
  'MT',
  'PA',
  'PB',
  'PE',
  'PI',
  'PR',
  'RJ',
  'RN',
  'RO',
  'RR',
  'RS',
  'SC',
  'SE',
  'SP',
  'TO',
] as const;
