import { describe, expect, it } from 'vitest';
import {
  diasAte,
  formatarCnpj,
  formatarDataHora,
  formatarMoeda,
  formatarMoedaCompacta,
  rotuloPrazo,
  suavizarCaixaAlta,
  urgencia,
} from './formatos';

// O Intl usa espaço não separável entre "R$" e o número.
const semNbsp = (s: string) => s.replace(/\u00a0/g, ' ');

describe('formatos', () => {
  it('formata moeda no padrão brasileiro', () => {
    expect(semNbsp(formatarMoeda(167325))).toBe('R$ 167.325,00');
    expect(semNbsp(formatarMoedaCompacta(3_629_445.3))).toBe('R$ 3,6 mi');
    expect(semNbsp(formatarMoedaCompacta(9_500))).toBe('R$ 9.500,00');
  });

  it('mostra data e hora no horário de Brasília', () => {
    expect(formatarDataHora('2026-12-18T11:00:01.000Z')).toBe('18/12 às 08:00');
  });

  it('conta dias de calendário em Brasília, não blocos de 24h', () => {
    const agora = new Date('2026-12-16T23:30:00-03:00'); // fim do dia 16 em Brasília
    expect(diasAte('2026-12-17T08:00:00-03:00', agora)).toBe(1); // faltam 8h30, mas é "amanhã"
    expect(diasAte('2026-12-16T23:59:00-03:00', agora)).toBe(0);
    // 01h UTC do dia 17 ainda é dia 16 em Brasília
    expect(diasAte('2026-12-17T01:00:00Z', agora)).toBe(0);
  });

  it('classifica urgência e escreve o rótulo do prazo', () => {
    expect([0, 1, 3, 10].map(urgencia)).toEqual(['critica', 'critica', 'alta', 'normal']);
    expect([0, 1, 7].map(rotuloPrazo)).toEqual(['Hoje', 'Amanhã', '7 dias']);
  });

  it('formata CNPJ', () => {
    expect(formatarCnpj('01612441000107')).toBe('01.612.441/0001-07');
  });

  it('suaviza textos inteiros em caixa alta e preserva os normais', () => {
    expect(suavizarCaixaAlta('AQUISIÇÃO DE MATERIAL DE LIMPEZA')).toBe(
      'Aquisição de material de limpeza',
    );
    expect(suavizarCaixaAlta('Aquisição de material do SUS')).toBe('Aquisição de material do SUS');
  });
});
