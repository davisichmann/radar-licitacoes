import { diasAte, formatarDataHora, rotuloPrazo, urgencia } from '../lib/formatos';
import styles from './Prazo.module.css';

interface Props {
  encerramento: string | null;
}

/** O bloco de contagem regressiva: o elemento que o olho deve achar primeiro. */
export function Prazo({ encerramento }: Props) {
  if (!encerramento) {
    return (
      <span className={styles.prazo} data-urgencia="normal">
        <span className={styles.rotulo}>sem prazo</span>
      </span>
    );
  }

  const dias = diasAte(encerramento);
  const nivel = urgencia(dias);
  const numerico = dias > 1;

  return (
    <span className={styles.prazo} data-urgencia={nivel}>
      {numerico ? (
        <>
          <span className={styles.numero}>{dias}</span>
          <span className={styles.rotulo}>dias</span>
        </>
      ) : (
        <span className={styles.palavra}>{rotuloPrazo(dias)}</span>
      )}
      <span className={styles.ate}>até {formatarDataHora(encerramento)}</span>
    </span>
  );
}
