import { describe, expect, it } from 'vitest';
import { dataHoraBrasiliaParaIso, hojeEmBrasilia, somarDias, validarData } from './datas.js';

describe('datas', () => {
  it('hoje em Brasília: 01h UTC do dia 15 ainda é dia 14 em Brasília', () => {
    expect(hojeEmBrasilia(new Date('2026-12-15T01:00:00Z'))).toBe('2026-12-14');
    expect(hojeEmBrasilia(new Date('2026-12-15T03:00:00Z'))).toBe('2026-12-15');
  });

  it('soma dias atravessando mês e ano', () => {
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(somarDias('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('valida datas', () => {
    expect(validarData('2026-12-14')).toBe('2026-12-14');
    expect(() => validarData('2026-02-30')).toThrow(/inválida/);
    expect(() => validarData('14/12/2026')).toThrow(/inválida/);
  });

  it('acrescenta o fuso de Brasília às datas do PNCP', () => {
    expect(dataHoraBrasiliaParaIso('2026-12-18T08:00:01')).toBe('2026-12-18T08:00:01-03:00');
    expect(new Date(dataHoraBrasiliaParaIso('2026-12-18T08:00:01')).toISOString()).toBe(
      '2026-12-18T11:00:01.000Z',
    );
    expect(dataHoraBrasiliaParaIso('2026-12-18T08:00:01Z')).toBe('2026-12-18T08:00:01Z');
  });
});
