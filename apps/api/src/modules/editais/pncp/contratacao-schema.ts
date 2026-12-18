import { z } from 'zod';

// Contrato com o PNCP: só os campos que usamos. Se a API mudar um deles de tipo
// ou parar de mandá-lo, a validação acusa na hora, em vez de gravar lixo no banco.
// .nullish() = pode vir null ou nem vir.
export const contratacaoSchema = z.object({
  numeroControlePNCP: z.string().min(1),
  anoCompra: z.number().int(),
  sequencialCompra: z.number().int(),
  orgaoEntidade: z.object({
    cnpj: z.string().regex(/^\d{14}$/),
    razaoSocial: z.string(),
    esferaId: z.string().nullish(),
  }),
  unidadeOrgao: z.object({
    nomeUnidade: z.string().nullish(),
    ufSigla: z.string().length(2),
    municipioNome: z.string().nullish(),
    codigoIbge: z.string().nullish(),
  }),
  modalidadeId: z.number().int(),
  modalidadeNome: z.string(),
  situacaoCompraId: z.number().int(),
  situacaoCompraNome: z.string(),
  objetoCompra: z.string(),
  informacaoComplementar: z.string().nullish(),
  valorTotalEstimado: z.number().nullish(),
  srp: z.boolean().nullish(),
  dataPublicacaoPncp: z.string(),
  dataAberturaProposta: z.string().nullish(),
  dataEncerramentoProposta: z.string().nullish(),
  dataAtualizacao: z.string(),
  dataAtualizacaoGlobal: z.string().nullish(),
  linkSistemaOrigem: z.string().nullish(),
});

export type Contratacao = z.infer<typeof contratacaoSchema>;
