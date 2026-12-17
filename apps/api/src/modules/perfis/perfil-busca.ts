import type { FiltrosBusca } from '../editais/busca/busca-schema.js';
import type { DadosPerfil } from './perfil-schema.js';

/**
 * Regra única de "perfil -> busca". A prévia da tela e os alertas (etapa 5)
 * usam esta mesma função, então nunca mostram resultados diferentes.
 */

/** Termos de busca do perfil: as palavras-chave ou, se não houver, as sugestões dos CNAEs. */
export function termosDoPerfil(palavrasChave: string[], sugestoesDosCnaes: string[]): string[] {
  const termos = palavrasChave.length ? palavrasChave : sugestoesDosCnaes;
  return termos
    .map((t) =>
      t
        .replace(/["()]/g, ' ')
        .replace(/\bOR\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((t) => t.length >= 2);
}

/**
 * Junta os termos com OR. Em websearch_to_tsquery o E (palavras lado a lado) tem
 * precedência sobre o OR, então "material de limpeza OR faxina" vira
 * (material E limpeza) OU faxina, que é o que queremos: cada termo inteiro é uma alternativa.
 */
export function consultaDosTermos(termos: string[]): string | undefined {
  return termos.length ? termos.join(' OR ') : undefined;
}

export function filtrosDoPerfil(
  perfil: Pick<
    DadosPerfil,
    'palavrasChave' | 'ufs' | 'modalidades' | 'valorMinimo' | 'valorMaximo'
  >,
  sugestoesDosCnaes: string[],
  pagina = { pagina: 1, porPagina: 5 },
): FiltrosBusca {
  return {
    q: consultaDosTermos(termosDoPerfil(perfil.palavrasChave, sugestoesDosCnaes)),
    uf: perfil.ufs.length ? perfil.ufs : undefined,
    modalidade: perfil.modalidades.length ? perfil.modalidades : undefined,
    valorMin: perfil.valorMinimo ?? undefined,
    valorMax: perfil.valorMaximo ?? undefined,
    incluirSemValor: true, // orçamento sigiloso não exclui o edital do perfil
    abertos: true,
    ordenar: 'relevancia',
    ...pagina,
  };
}
