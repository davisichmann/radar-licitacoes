import type { Queryable } from '../db/queryable.js';
import type { EditalParaGravar } from '../modules/editais/edital-mapper.js';
import { upsertEdital } from '../modules/editais/edital-repository.js';

let sequencial = 0;

const emDias = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString();

/**
 * "Fábrica" de editais para testes: cria um edital válido com valores padrão
 * e deixa o teste sobrescrever só o que importa para ele. O teste fica curto
 * e mostra apenas o que é relevante para o comportamento testado.
 */
export async function criarEdital(db: Queryable, dados: Partial<EditalParaGravar> = {}) {
  sequencial++;
  const edital: EditalParaGravar = {
    numeroControlePncp: `00000000000191-1-${String(sequencial).padStart(6, '0')}/2026`,
    orgaoCnpj: '00000000000191',
    orgaoRazaoSocial: 'MUNICIPIO DE TESTE',
    orgaoEsfera: 'M',
    anoCompra: 2026,
    sequencialCompra: sequencial,
    unidadeNome: null,
    uf: 'PR',
    municipioNome: 'Curitiba',
    municipioIbge: null,
    modalidadeId: 6,
    modalidadeNome: 'Pregão - Eletrônico',
    situacaoId: 1,
    situacaoNome: 'Divulgada no PNCP',
    objeto: 'Aquisição de material de expediente',
    informacaoComplementar: null,
    valorEstimado: 10_000,
    srp: false,
    dataPublicacao: emDias(-1),
    dataAberturaProposta: emDias(0),
    dataEncerramentoProposta: emDias(10),
    dataAtualizacaoPncp: emDias(-1),
    linkSistemaOrigem: null,
    payload: {},
    ...dados,
  };
  await upsertEdital(db, edital);
  const { rows } = await db.query<{ id: string }>(
    'SELECT id FROM editais WHERE numero_controle_pncp = $1',
    [edital.numeroControlePncp],
  );
  return Number(rows[0]!.id);
}

export { emDias };
