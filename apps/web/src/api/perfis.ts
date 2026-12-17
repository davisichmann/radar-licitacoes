import { requisitar } from './cliente';
import type { PaginaEditais } from './editais';

export interface Cnae {
  codigo: string;
  codigoFormatado: string;
  descricao: string;
  sugestoes: string[];
}

/** O que o usuário edita no formulário. */
export interface DadosPerfil {
  nome: string;
  palavrasChave: string[];
  cnaes: string[]; // códigos
  ufs: string[];
  modalidades: number[];
  valorMinimo: number | null;
  valorMaximo: number | null;
  alertaEmail: boolean;
  alertaWhatsapp: boolean;
  ativo: boolean;
}

/** O que a API devolve: os CNAEs vêm com descrição e sugestões. */
export interface Perfil extends Omit<DadosPerfil, 'cnaes'> {
  id: number;
  cnaes: Cnae[];
  criadoEm: string;
  atualizadoEm: string;
}

export const PERFIL_VAZIO: DadosPerfil = {
  nome: '',
  palavrasChave: [],
  cnaes: [],
  ufs: [],
  modalidades: [],
  valorMinimo: null,
  valorMaximo: null,
  alertaEmail: true,
  alertaWhatsapp: false,
  ativo: true,
};

export const listarPerfis = (signal?: AbortSignal) =>
  requisitar<{ itens: Perfil[] }>('/perfis', { signal }).then((r) => r.itens);

export const criarPerfil = (dados: DadosPerfil) =>
  requisitar<Perfil>('/perfis', { metodo: 'POST', corpo: dados });

export const atualizarPerfil = (id: number, dados: DadosPerfil) =>
  requisitar<Perfil>(`/perfis/${id}`, { metodo: 'PUT', corpo: dados });

export const excluirPerfil = (id: number) =>
  requisitar<void>(`/perfis/${id}`, { metodo: 'DELETE' });

export const previaDoPerfil = (dados: Partial<DadosPerfil>, signal?: AbortSignal) =>
  requisitar<PaginaEditais>('/perfis/previa', { metodo: 'POST', corpo: dados, signal });

export const buscarCnaes = (q: string, signal?: AbortSignal) =>
  requisitar<{ itens: Cnae[] }>(`/cnaes?q=${encodeURIComponent(q)}`, { signal }).then(
    (r) => r.itens,
  );

/** Sugestões como "notebooks, laptops" viram duas palavras-chave: "notebooks" e "laptops". */
export function separarSugestao(sugestao: string): string[] {
  return sugestao
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
}
