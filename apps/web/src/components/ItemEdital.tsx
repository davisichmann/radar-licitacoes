import type { CSSProperties } from 'react';
import type { EditalResumo } from '../api/editais';
import { formatarMoedaCompacta, suavizarCaixaAlta } from '../lib/formatos';
import { Prazo } from './Prazo';
import styles from './ItemEdital.module.css';

interface Props {
  edital: EditalResumo;
  indice: number;
  compacto?: boolean;
  onAbrir: (id: number) => void;
}

export function ItemEdital({ edital, indice, compacto = false, onAbrir }: Props) {
  const local = [edital.municipio, edital.uf].filter(Boolean).join(' · ');
  return (
    <li
      className={styles.item}
      data-compacto={compacto}
      // Índice vira variável CSS para a animação de entrada em cascata.
      style={{ '--i': Math.min(indice % 20, 12) } as CSSProperties}
    >
      <button type="button" className={styles.linha} onClick={() => onAbrir(edital.id)}>
        <Prazo encerramento={edital.dataEncerramentoProposta} />

        <span className={styles.corpo}>
          <span className={styles.meta}>
            <span className={styles.modalidade}>{edital.modalidade.nome}</span>
            <span>{local}</span>
            {edital.srp && (
              <span className={styles.selo} title="Sistema de Registro de Preços">
                SRP
              </span>
            )}
          </span>
          <span className={styles.objeto}>{suavizarCaixaAlta(edital.objeto)}</span>
          <span className={styles.orgao}>{edital.orgao.razaoSocial}</span>
        </span>

        <span className={styles.valor}>
          {edital.valorEstimado === null ? (
            <span className={styles.sigiloso}>valor sigiloso</span>
          ) : (
            formatarMoedaCompacta(edital.valorEstimado)
          )}
        </span>
      </button>
    </li>
  );
}
