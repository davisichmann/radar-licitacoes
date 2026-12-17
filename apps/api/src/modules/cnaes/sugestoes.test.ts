import { describe, expect, it } from 'vitest';
import { extrairSugestoes, formatarCnae } from './sugestoes.js';

describe('extrairSugestoes', () => {
  it('pega o produto antes do ";" ou de ", COMÉRCIO..." (atividades reais do CNAE 4751-2/01)', () => {
    expect(
      extrairSugestoes([
        'IMPRESSORAS PARA COMPUTADORES; COMÉRCIO VAREJISTA',
        'APLICATIVOS INFORMÁTICOS, COMÉRCIO VAREJISTA DE',
        'NOTEBOOKS, LAPTOPS; COMÉRCIO VAREJISTA',
      ]),
    ).toEqual(['impressoras para computadores', 'aplicativos informáticos', 'notebooks, laptops']);
  });

  it('descarta frases longas demais para aparecer num edital', () => {
    expect(
      extrairSugestoes([
        'ASSESSORIA EM INFORMÁTICA ASSOCIADO À VENDA DE COMPUTADORES E PERIFÉRICOS',
      ]),
    ).toEqual([]);
  });

  it('remove repetidas, mesmo com diferença de acento', () => {
    expect(extrairSugestoes(['FAXINA; SERVIÇOS DE', 'FAXÍNA, SERVIÇOS DE'])).toEqual(['faxina']);
  });

  it('formata o código', () => {
    expect(formatarCnae('4751201')).toBe('4751-2/01');
  });
});
