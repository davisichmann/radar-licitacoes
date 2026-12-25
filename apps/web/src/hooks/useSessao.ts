import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErroApi } from '../api/cliente';
import { criarConta, entrar, sair, usuarioAtual, type Usuario } from '../api/conta';

const CHAVE = ['sessao'];

/**
 * Quem está logado. A fonte da verdade é a API (GET /auth/eu): o front não consegue
 * ler o cookie httpOnly, e nem deveria. 401 significa "ninguém logado" (null), e não erro.
 */
export function useSessao() {
  return useQuery({
    queryKey: CHAVE,
    queryFn: async ({ signal }): Promise<Usuario | null> => {
      try {
        return await usuarioAtual(signal);
      } catch (erro) {
        if (erro instanceof ErroApi && erro.status === 401) return null;
        throw erro;
      }
    },
    staleTime: Infinity, // só muda quando entramos ou saímos
    retry: false,
  });
}

export function useEntrar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: entrar,
    onSuccess: (usuario) => qc.setQueryData(CHAVE, usuario),
  });
}

export function useCriarConta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: criarConta,
    onSuccess: (usuario) => qc.setQueryData(CHAVE, usuario),
  });
}

export function useSair() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: sair,
    onSuccess: () => {
      qc.setQueryData(CHAVE, null);
      // Dados de um usuário não ficam para o próximo.
      qc.removeQueries({ queryKey: ['perfis'] });
      qc.removeQueries({ queryKey: ['novidades'] });
      qc.removeQueries({ queryKey: ['salvos'] });
    },
  });
}
