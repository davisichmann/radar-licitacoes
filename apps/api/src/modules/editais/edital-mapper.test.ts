import { describe, expect, it } from 'vitest';
import fixture from '../../../test/fixtures/pncp-contratacao.json' with { type: 'json' };
import { mapearContratacao } from './edital-mapper.js';
import { contratacaoSchema } from './pncp/contratacao-schema.js';

describe('mapearContratacao (com uma resposta real do PNCP)', () => {
  const contratacao = contratacaoSchema.parse(fixture);
  const edital = mapearContratacao(contratacao, fixture);

  it('converte identificação, órgão e local', () => {
    expect(edital).toMatchObject({
      numeroControlePncp: '01612441000107-1-000181/2026',
      orgaoCnpj: '01612441000107',
      orgaoRazaoSocial: 'MUNICIPIO DE BELA VISTA DO CAROBA',
      orgaoEsfera: 'M',
      uf: 'PR',
      municipioNome: 'Bela Vista da Caroba',
      municipioIbge: '4102752',
      modalidadeId: 6,
      valorEstimado: 167325,
      srp: true,
    });
  });

  it('grava as datas no horário de Brasília', () => {
    expect(edital.dataEncerramentoProposta).toBe('2026-12-18T08:00:01-03:00');
    expect(edital.dataAtualizacaoPncp).toBe('2026-12-10T00:00:07-03:00'); // a "global"
  });

  it('trata valor 0 como não informado (orçamento sigiloso)', () => {
    const sigiloso = mapearContratacao({ ...contratacao, valorTotalEstimado: 0 }, fixture);
    expect(sigiloso.valorEstimado).toBeNull();
  });

  it('guarda a resposta original no payload', () => {
    expect(edital.payload).toBe(fixture);
  });
});
