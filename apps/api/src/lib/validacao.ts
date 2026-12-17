import type { z } from 'zod';

/** Formato padrão das respostas 400 da API. */
export function erroDeValidacao(erro: z.ZodError) {
  return {
    erro: 'parametros_invalidos',
    detalhes: erro.issues.map((i) => ({ campo: i.path.join('.'), mensagem: i.message })),
  };
}
