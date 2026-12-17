import { formatarDataPorExtenso } from '../lib/formatos';
import type { Aba } from '../hooks/useEstadoNaUrl';
import styles from './Masthead.module.css';

interface Props {
  totalAbertos: number | undefined;
  aba: Aba;
  onTrocarAba: (aba: Aba) => void;
}

const numero = new Intl.NumberFormat('pt-BR');

export function Masthead({ totalAbertos, aba, onTrocarAba }: Props) {
  return (
    <header className={styles.masthead}>
      <div className={styles.linhaEdicao}>
        <span>Edição de {formatarDataPorExtenso(new Date())}</span>
        <span className={styles.fonte}>Fonte: Portal Nacional de Contratações Públicas</span>
      </div>

      <div className={styles.titulo}>
        <h1>
          Radar <em>de</em> Licitações
        </h1>
        <p className={styles.contador} aria-live="polite">
          <RadarAnimado />
          {totalAbertos === undefined ? (
            <span className={styles.contadorCarregando}>sintonizando…</span>
          ) : (
            <>
              <strong>{numero.format(totalAbertos)}</strong> editais recebendo propostas
            </>
          )}
        </p>
      </div>

      <nav className={styles.abas} aria-label="Seções">
        <button type="button" aria-current={aba === 'busca'} onClick={() => onTrocarAba('busca')}>
          Busca
        </button>
        <button type="button" aria-current={aba === 'prazos'} onClick={() => onTrocarAba('prazos')}>
          Painel de prazos
        </button>
      </nav>
    </header>
  );
}

/** O "radar": arcos concêntricos com um feixe girando. Puro SVG + CSS. */
function RadarAnimado() {
  return (
    <svg className={styles.radar} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="14" />
      <circle cx="16" cy="16" r="9" />
      <circle cx="16" cy="16" r="4" />
      <path className={styles.feixe} d="M16 16 L16 2 A14 14 0 0 1 28.1 9 Z" />
      <circle className={styles.ponto} cx="22" cy="10" r="1.6" />
    </svg>
  );
}
