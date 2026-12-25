// Novidades: os editais que o Radar encontrou para os perfis do usuário.
import { requisitar } from './cliente';
import type { EditalResumo } from './editais';

export interface ResumoNovidades {
  /** Editais diferentes ainda não vistos: o número ao lado de "Novidades" no menu. */
  naoVistas: number;
  perfis: { id: number; nome: string; ativo: boolean; naoVistas: number; total: number }[];
}

export interface Novidade extends EditalResumo {
  novo: boolean;
  encontradoEm: string;
  perfis: { id: number; nome: string }[];
}

export interface PaginaNovidades {
  itens: Novidade[];
  total: number;
  pagina: number;
  porPagina: number;
  totalPaginas: number;
}

export const resumoNovidades = (signal?: AbortSignal) =>
  requisitar<ResumoNovidades>('/novidades/resumo', { signal });

export function listarNovidades(perfilId: number | null, pagina: number, signal?: AbortSignal) {
  const p = new URLSearchParams({ pagina: String(pagina) });
  if (perfilId !== null) p.set('perfil', String(perfilId));
  return requisitar<PaginaNovidades>(`/novidades?${p}`, { signal });
}

/** Sem alvo: marca todas. Com editalId: só aquele edital. Com perfilId: todas do perfil. */
export const marcarVistas = (alvo: { editalId?: number; perfilId?: number } = {}) =>
  requisitar<{ marcadas: number }>('/novidades/vistas', { metodo: 'POST', corpo: alvo });
