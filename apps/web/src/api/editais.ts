// Tipos e chamadas da API de editais. Espelham o que o back devolve em GET /editais.
// Se o contrato mudar no back, é aqui que o TypeScript vai acusar no front.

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

export class ErroApi extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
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

async function obter<T>(caminho: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`/api${caminho}`, { signal, headers: { accept: 'application/json' } });
  if (!res.ok) {
    const corpo = (await res.json().catch(() => null)) as {
      mensagem?: string;
      detalhes?: Array<{ campo: string; mensagem: string }>;
    } | null;
    const detalhe = corpo?.detalhes?.map((d) => `${d.campo}: ${d.mensagem}`).join('; ');
    throw new ErroApi(detalhe || corpo?.mensagem || `Erro ${res.status}`, res.status);
  }
  return res.json() as Promise<T>;
}

export function buscarEditais(filtros: Filtros, pagina: number, signal?: AbortSignal) {
  return obter<PaginaEditais>(`/editais?${paraQueryString(filtros, pagina)}`, signal);
}

export function buscarEdital(id: number, signal?: AbortSignal) {
  return obter<EditalDetalhe>(`/editais/${id}`, signal);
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
