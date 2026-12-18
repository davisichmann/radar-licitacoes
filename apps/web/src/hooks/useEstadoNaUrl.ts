import { useCallback, useEffect, useState } from 'react';
import type { Filtros, Ordenacao } from '../api/editais';

export type Aba = 'busca' | 'prazos';

export interface EstadoTela extends Filtros {
  aba: Aba;
  /** Edital aberto na gaveta de detalhes: o link pode ser compartilhado. */
  edital?: number;
}

const ORDENACOES: Ordenacao[] = ['relevancia', 'prazo', 'publicacao', 'valor'];

function numero(v: string | null) {
  if (v === null || v.trim() === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

export function lerDaUrl(search: string): EstadoTela {
  const p = new URLSearchParams(search);
  const lista = (chave: string) =>
    p
      .get(chave)
      ?.split(',')
      .map((s) => s.trim())
      .filter(Boolean) ?? undefined;
  const ordenar = p.get('ordenar') as Ordenacao | null;
  return {
    aba: p.get('aba') === 'prazos' ? 'prazos' : 'busca',
    q: p.get('q') ?? undefined,
    uf: lista('uf'),
    modalidade: lista('modalidade')?.map(Number).filter(Number.isFinite),
    valorMin: numero(p.get('valorMin')),
    valorMax: numero(p.get('valorMax')),
    ordenar: ordenar && ORDENACOES.includes(ordenar) ? ordenar : undefined,
    edital: numero(p.get('edital')),
  };
}

export function escreverNaUrl(estado: EstadoTela): string {
  const p = new URLSearchParams();
  if (estado.aba !== 'busca') p.set('aba', estado.aba);
  if (estado.q) p.set('q', estado.q);
  if (estado.uf?.length) p.set('uf', estado.uf.join(','));
  if (estado.modalidade?.length) p.set('modalidade', estado.modalidade.join(','));
  if (estado.valorMin !== undefined) p.set('valorMin', String(estado.valorMin));
  if (estado.valorMax !== undefined) p.set('valorMax', String(estado.valorMax));
  if (estado.ordenar) p.set('ordenar', estado.ordenar);
  if (estado.edital !== undefined) p.set('edital', String(estado.edital));
  const s = p.toString();
  return s ? `?${s}` : '';
}

/**
 * Guarda os filtros na URL (?q=limpeza&uf=PR). Assim a busca sobrevive a um F5,
 * o botão "voltar" funciona e dá para mandar o link de uma busca para alguém.
 */
export function useEstadoNaUrl() {
  const [estado, setEstado] = useState<EstadoTela>(() => lerDaUrl(window.location.search));

  useEffect(() => {
    const url = `${window.location.pathname}${escreverNaUrl(estado)}`;
    if (url !== `${window.location.pathname}${window.location.search}`) {
      window.history.replaceState(null, '', url);
    }
  }, [estado]);

  const atualizar = useCallback((parcial: Partial<EstadoTela>) => {
    setEstado((atual) => ({ ...atual, ...parcial }));
  }, []);

  return [estado, atualizar] as const;
}
