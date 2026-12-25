import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import {
  listarNovidades,
  marcarVistas,
  resumoNovidades,
  type PaginaNovidades,
} from '../api/novidades';
import { useSessao } from './useSessao';

/** Tudo de novidades fica sob esta chave: invalidar ela recarrega a lista e o contador. */
export const CHAVE_NOVIDADES = ['novidades'];

/**
 * Contador do menu. Só pergunta à API se houver alguém logado, e repete a cada 5 minutos
 * (o worker procura de hora em hora; quem deixa a aba aberta vê o número subir sozinho).
 */
export function useResumoNovidades() {
  const logado = Boolean(useSessao().data);
  return useQuery({
    queryKey: [...CHAVE_NOVIDADES, 'resumo'],
    queryFn: ({ signal }) => resumoNovidades(signal),
    enabled: logado,
    refetchInterval: 5 * 60_000,
  });
}

export function useNovidades(perfilId: number | null) {
  return useInfiniteQuery({
    queryKey: [...CHAVE_NOVIDADES, 'lista', perfilId],
    queryFn: ({ pageParam, signal }) => listarNovidades(perfilId, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (ultima) =>
      ultima.pagina < ultima.totalPaginas ? ultima.pagina + 1 : undefined,
    placeholderData: keepPreviousData,
  });
}

/**
 * Marcar um edital só (ao abrir): o item perde o selo "Novo" ali mesmo, no cache, sem
 * recarregar a lista. Se recarregasse, ele pularia para o fim (vistos vão por último)
 * enquanto a pessoa ainda está lendo. Só o contador é pedido de novo à API.
 * Marcar várias (perfil ou todas): recarrega tudo.
 */
export function useMarcarVistas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: marcarVistas,
    onSuccess: (_resposta, alvo) => {
      if (alvo?.editalId === undefined) return qc.invalidateQueries({ queryKey: CHAVE_NOVIDADES });
      qc.setQueriesData<InfiniteData<PaginaNovidades>>(
        { queryKey: [...CHAVE_NOVIDADES, 'lista'] },
        (dados) =>
          dados && {
            ...dados,
            pages: dados.pages.map((p) => ({
              ...p,
              itens: p.itens.map((n) => (n.id === alvo.editalId ? { ...n, novo: false } : n)),
            })),
          },
      );
      return qc.invalidateQueries({ queryKey: [...CHAVE_NOVIDADES, 'resumo'] });
    },
  });
}
