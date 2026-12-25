import type { CSSProperties } from 'react';
import type { EditalResumo } from '../api/editais';
import { useEstaSalvo } from '../hooks/useSalvos';
import { formatarMoedaCompacta, suavizarCaixaAlta } from '../lib/formatos';
import { Prazo } from './Prazo';
import styles from './ItemEdital.module.css';

interface Props {
  edital: EditalResumo;
  indice: number;
  compacto?: boolean;
  /** Nas novidades: o usuário ainda não abriu este edital. */
  novo?: boolean;
  /** Nas novidades: os perfis com que o edital casou. */
  perfis?: string[];
  onAbrir: (id: number) => void;
}

export function ItemEdital({ edital, indice, compacto = false, novo, perfis, onAbrir }: Props) {
  const local = [edital.municipio, edital.uf].filter(Boolean).join(' · ');
  const salvo = useEstaSalvo(edital.id);
  return (
    <li
      className={styles.item}
      data-compacto={compacto}
      data-novo={novo}
      // Índice vira variável CSS para a animação de entrada em cascata.
      style={{ '--i': Math.min(indice % 20, 12) } as CSSProperties}
    >
      <button type="button" className={styles.linha} onClick={() => onAbrir(edital.id)}>
        <Prazo encerramento={edital.dataEncerramentoProposta} />

        <span className={styles.corpo}>
          <span className={styles.meta}>
            {novo && <span className={styles.novo}>Novo</span>}
            <span className={styles.modalidade}>{edital.modalidade.nome}</span>
            <span>{local}</span>
            {salvo && (
              <span className={styles.salvo} title="Você acompanha este edital">
                ★ Acompanhando
              </span>
            )}
            {edital.srp && (
              <span className={styles.selo} title="Sistema de Registro de Preços">
                SRP
              </span>
            )}
          </span>
          <span className={styles.objeto}>{suavizarCaixaAlta(edital.objeto)}</span>
          <span className={styles.orgao}>{edital.orgao.razaoSocial}</span>
          {perfis && perfis.length > 0 && (
            <span className={styles.perfis}>
              {perfis.length === 1 ? 'Perfil' : 'Perfis'}: {perfis.join(' · ')}
            </span>
          )}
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
