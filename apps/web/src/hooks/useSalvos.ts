import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { EditalResumo } from '../api/editais';
import {
  listarSalvos,
  removerEncerrados,
  removerSalvo,
  salvarEdital,
  type EditalSalvo,
} from '../api/salvos';
import { diasAte } from '../lib/formatos';
import { useSessao } from './useSessao';

export const CHAVE_SALVOS = ['salvos'];

/** A lista inteira (são no máximo 300). Sem ninguém logado, nem pergunta. */
export function useSalvos() {
  const logado = Boolean(useSessao().data);
  return useQuery({
    queryKey: CHAVE_SALVOS,
    queryFn: ({ signal }) => listarSalvos(signal),
    enabled: logado,
  });
}

/** Este edital está salvo? Usado pelo selo ★ nas listas e pelo botão da gaveta. */
export function useEstaSalvo(id: number) {
  return useSalvos().data?.some((s) => s.id === id) ?? false;
}

/** Quantos salvos encerram hoje ou amanhã: o número vermelho no menu. */
export function useSalvosUrgentes() {
  const salvos = useSalvos().data ?? [];
  return salvos.filter(
    (s) =>
      s.recebendoPropostas &&
      s.dataEncerramentoProposta &&
      diasAte(s.dataEncerramentoProposta) <= 1,
  ).length;
}

/**
 * Salvar ou remover com atualização otimista: a lista no cache muda antes da resposta,
 * e o botão reage na hora. Se a API recusar, o cache volta ao que era (onError) e o
 * erro fica em `mutation.error` para a tela mostrar. No fim, recarrega da API de qualquer
 * jeito (onSettled), que é a fonte da verdade.
 */
export function useAlternarSalvo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ edital, salvar }: { edital: EditalResumo; salvar: boolean }) =>
      salvar ? salvarEdital(edital.id) : removerSalvo(edital.id),
    onMutate: async ({ edital, salvar }) => {
      // Cancela uma recarga em andamento, que poderia sobrescrever a mudança otimista.
      await qc.cancelQueries({ queryKey: CHAVE_SALVOS });
      const antes = qc.getQueryData<EditalSalvo[]>(CHAVE_SALVOS);
      qc.setQueryData<EditalSalvo[]>(CHAVE_SALVOS, (lista = []) =>
        salvar
          ? [
              ...lista.filter((s) => s.id !== edital.id),
              {
                ...edital,
                salvoEm: new Date().toISOString(),
                // Palpite até a API responder (a situação exata vem na recarga do onSettled).
                recebendoPropostas:
                  edital.dataEncerramentoProposta !== null &&
                  new Date(edital.dataEncerramentoProposta) > new Date(),
              },
            ]
          : lista.filter((s) => s.id !== edital.id),
      );
      return { antes };
    },
    onError: (_erro, _vars, contexto) => qc.setQueryData(CHAVE_SALVOS, contexto?.antes),
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE_SALVOS }),
  });
}

export function useRemoverEncerrados() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: removerEncerrados,
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE_SALVOS }),
  });
}
