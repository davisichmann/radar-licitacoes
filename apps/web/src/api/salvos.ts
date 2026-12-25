// Editais que o usuário marcou para acompanhar.
import { requisitar } from './cliente';
import type { EditalResumo } from './editais';

export interface EditalSalvo extends EditalResumo {
  salvoEm: string;
  /** Ainda dá para mandar proposta? */
  recebendoPropostas: boolean;
}

export const listarSalvos = (signal?: AbortSignal) =>
  requisitar<{ itens: EditalSalvo[] }>('/salvos', { signal }).then((r) => r.itens);

export const salvarEdital = (id: number) => requisitar<void>(`/salvos/${id}`, { metodo: 'PUT' });

export const removerSalvo = (id: number) => requisitar<void>(`/salvos/${id}`, { metodo: 'DELETE' });

export const removerEncerrados = () =>
  requisitar<{ removidos: number }>('/salvos/encerrados', { metodo: 'DELETE' });
