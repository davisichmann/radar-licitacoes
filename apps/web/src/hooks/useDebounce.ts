import { useEffect, useState } from 'react';

/**
 * Devolve o valor só depois que ele parar de mudar por `ms` milissegundos.
 * Na busca: digitar "limpeza" não dispara 7 requisições, só uma, quando a pessoa para.
 */
export function useDebounce<T>(valor: T, ms = 350): T {
  const [atrasado, setAtrasado] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setAtrasado(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return atrasado;
}
