import { describe, expect, it } from 'vitest';
import { consultaDosTermos, filtrosDoPerfil, termosDoPerfil } from './perfil-busca.js';

describe('perfil -> busca', () => {
  it('usa as palavras-chave; sem elas, as sugestões dos CNAEs', () => {
    expect(termosDoPerfil(['notebooks'], ['impressoras'])).toEqual(['notebooks']);
    expect(termosDoPerfil([], ['impressoras', 'monitores de vídeo'])).toEqual([
      'impressoras',
      'monitores de vídeo',
    ]);
  });

  it('limpa caracteres que mudariam o sentido da busca', () => {
    expect(termosDoPerfil(['"limpeza" (predial)', 'pneus OR rodas'], [])).toEqual([
      'limpeza predial',
      'pneus rodas',
    ]);
  });

  it('junta os termos com OR', () => {
    expect(consultaDosTermos(['material de limpeza', 'faxina'])).toBe(
      'material de limpeza OR faxina',
    );
    expect(consultaDosTermos([])).toBeUndefined();
  });

  it('converte o perfil em filtros de busca', () => {
    const filtros = filtrosDoPerfil(
      {
        palavrasChave: ['notebooks'],
        ufs: ['PR'],
        modalidades: [],
        valorMinimo: null,
        valorMaximo: 100000,
      },
      [],
    );
    expect(filtros).toMatchObject({
      q: 'notebooks',
      uf: ['PR'],
      modalidade: undefined,
      valorMin: undefined,
      valorMax: 100000,
      incluirSemValor: true,
      abertos: true,
      ordenar: 'relevancia',
    });
  });
});
