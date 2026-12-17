import { z } from 'zod';
import { UFS } from '../editais/busca/busca-schema.js';
import { MODALIDADES_COLETADAS } from '../editais/coletor.js';

const semRepetidos = <T>(lista: T[], chave: (item: T) => unknown = (i) => i) => {
  const vistas = new Set();
  return lista.filter((item) => {
    const k = chave(item);
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  });
};

const valor = z.number().nonnegative().max(1e12).nullable().default(null);

export const perfilSchema = z
  .object({
    nome: z.string().trim().min(1).max(80),
    palavrasChave: z
      .array(z.string().trim().min(2).max(60))
      .max(30)
      .default([])
      .transform((l) => semRepetidos(l, (p) => p.toLocaleLowerCase('pt-BR'))),
    // Aceita "4751-2/01" ou "4751201"; guarda só os dígitos.
    cnaes: z
      .array(
        z
          .string()
          .transform((c) => c.replace(/\D/g, ''))
          .pipe(z.string().length(7, { error: 'CNAE deve ter 7 dígitos' })),
      )
      .max(10)
      .default([])
      .transform((l) => semRepetidos(l)),
    ufs: z
      .array(z.enum(UFS))
      .default([])
      .transform((l) => semRepetidos(l)),
    modalidades: z
      .array(
        z
          .number()
          .int()
          .refine((m) => (MODALIDADES_COLETADAS as readonly number[]).includes(m), {
            error: 'Modalidade não acompanhada',
          }),
      )
      .default([])
      .transform((l) => semRepetidos(l)),
    valorMinimo: valor,
    valorMaximo: valor,
    alertaEmail: z.boolean().default(true),
    alertaWhatsapp: z.boolean().default(false),
    ativo: z.boolean().default(true),
  })
  .refine((p) => p.palavrasChave.length > 0 || p.cnaes.length > 0, {
    error: 'Informe ao menos uma palavra-chave ou um CNAE',
    path: ['palavrasChave'],
  })
  .refine(
    (p) => p.valorMinimo === null || p.valorMaximo === null || p.valorMinimo <= p.valorMaximo,
    {
      error: 'O valor mínimo não pode ser maior que o máximo',
      path: ['valorMinimo'],
    },
  );

export type DadosPerfil = z.infer<typeof perfilSchema>;

export const MAX_PERFIS_POR_USUARIO = 10;
