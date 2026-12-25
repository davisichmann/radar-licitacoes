import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  atualizarPerfil,
  buscarCnaes,
  criarPerfil,
  excluirPerfil,
  listarPerfis,
  previaDoPerfil,
  type DadosPerfil,
} from '../api/perfis';
import { CHAVE_NOVIDADES } from './useNovidades';

const CHAVE = ['perfis'];

export function usePerfis() {
  return useQuery({ queryKey: CHAVE, queryFn: ({ signal }) => listarPerfis(signal) });
}

/**
 * Criar ou atualizar: depois de salvar, a lista é recarregada da API (fonte da verdade).
 * As novidades também: a API recalcula as do perfil ao salvar.
 */
export function useSalvarPerfil(id: number | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dados: DadosPerfil) =>
      id === null ? criarPerfil(dados) : atualizarPerfil(id, dados),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: CHAVE }),
        qc.invalidateQueries({ queryKey: CHAVE_NOVIDADES }),
      ]),
  });
}

export function useExcluirPerfil() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: excluirPerfil,
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: CHAVE }),
        qc.invalidateQueries({ queryKey: CHAVE_NOVIDADES }),
      ]),
  });
}

/** Sem palavra-chave nem CNAE o perfil não tem o que buscar: a prévia nem é pedida. */
export function usePrevia(dados: DadosPerfil) {
  const temCriterio = dados.palavrasChave.length > 0 || dados.cnaes.length > 0;
  return useQuery({
    queryKey: ['previa', dados],
    queryFn: ({ signal }) => previaDoPerfil(dados, signal),
    enabled: temCriterio,
    placeholderData: keepPreviousData, // mantém a lista antiga enquanto a nova chega (sem piscar)
    retry: false,
  });
}

export function useBuscaCnaes(termo: string) {
  const q = termo.trim();
  return useQuery({
    queryKey: ['cnaes', q],
    queryFn: ({ signal }) => buscarCnaes(q, signal),
    enabled: q.length >= 2,
    staleTime: Infinity, // a tabela de CNAE praticamente não muda
    placeholderData: keepPreviousData,
  });
}
