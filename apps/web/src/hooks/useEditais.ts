import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { buscarEdital, buscarEditais, type Filtros } from '../api/editais';

/**
 * Busca paginada com "carregar mais". O TanStack Query cuida do que daria muito
 * trabalho à mão: cache por filtro, cancelar a requisição antiga quando o filtro muda,
 * estados de carregando/erro e tentar de novo.
 */
export function useEditais(filtros: Filtros) {
  return useInfiniteQuery({
    // A chave identifica o resultado no cache: filtros diferentes, cache diferente.
    queryKey: ['editais', filtros],
    queryFn: ({ pageParam, signal }) => buscarEditais(filtros, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (ultima) =>
      ultima.pagina < ultima.totalPaginas ? ultima.pagina + 1 : undefined,
    // Enquanto o novo filtro carrega, mantém os resultados anteriores na tela (sem "piscar").
    placeholderData: keepPreviousData,
  });
}

/** Total de editais abertos, sem filtro: o número do cabeçalho. */
export function useTotalAbertos() {
  return useQuery({
    queryKey: ['total-abertos'],
    queryFn: ({ signal }) => buscarEditais({}, 1, signal).then((p) => p.total),
    staleTime: 5 * 60_000,
  });
}

export function useEdital(id: number | null) {
  return useQuery({
    queryKey: ['edital', id],
    queryFn: ({ signal }) => buscarEdital(id!, signal),
    enabled: id !== null,
  });
}
