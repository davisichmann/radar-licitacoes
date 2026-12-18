import { z } from 'zod';

export const UFS = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
] as const;

/** Aceita "PR,SC" na URL e transforma em ['PR', 'SC']. */
function listaSeparadaPorVirgula<T extends z.ZodType>(item: T) {
  return z.preprocess(
    (valor) =>
      typeof valor === 'string'
        ? valor
            .split(',')
            .map((parte) => parte.trim())
            .filter(Boolean)
        : valor,
    z.array(item).min(1),
  );
}

/**
 * Booleano vindo da URL. Cuidado: z.coerce.boolean() transforma a string "false" em true
 * (qualquer string não vazia é "verdadeira" em JavaScript). Por isso o enum explícito.
 */
const booleanoDaUrl = z.enum(['true', 'false']).transform((v) => v === 'true');

export const buscaSchema = z
  .object({
    q: z
      .string()
      .trim()
      .max(200)
      .optional()
      .transform((v) => v || undefined),
    uf: listaSeparadaPorVirgula(
      z
        .string()
        .trim()
        .toUpperCase()
        .pipe(z.enum(UFS, { error: 'UF inválida' })),
    ).optional(),
    modalidade: listaSeparadaPorVirgula(z.coerce.number().int().positive()).optional(),
    valorMin: z.coerce.number().nonnegative().optional(),
    valorMax: z.coerce.number().nonnegative().optional(),
    // Editais com orçamento sigiloso não têm valor: entram ou não no filtro de valor?
    // Padrão: entram, para a empresa não perder oportunidade por falta de informação.
    incluirSemValor: booleanoDaUrl.default(true),
    // Só editais recebendo propostas: situação "Divulgada" e prazo no futuro.
    abertos: booleanoDaUrl.default(true),
    ordenar: z.enum(['relevancia', 'prazo', 'publicacao', 'valor']).optional(),
    pagina: z.coerce.number().int().min(1).default(1),
    porPagina: z.coerce.number().int().min(1).max(50).default(20),
  })
  .refine((f) => f.valorMin === undefined || f.valorMax === undefined || f.valorMin <= f.valorMax, {
    message: 'valorMin não pode ser maior que valorMax',
    path: ['valorMin'],
  })
  .transform((f) => ({
    ...f,
    // Sem texto não há relevância para ordenar: o padrão vira o prazo mais próximo.
    ordenar:
      f.ordenar === 'relevancia' && !f.q ? 'prazo' : (f.ordenar ?? (f.q ? 'relevancia' : 'prazo')),
  }));

export type FiltrosBusca = z.infer<typeof buscaSchema>;

export const idSchema = z.object({ id: z.coerce.number().int().positive() });
