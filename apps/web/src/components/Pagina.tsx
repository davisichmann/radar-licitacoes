import type { ReactNode } from 'react';
import type { Aba } from '../hooks/useEstadoNaUrl';
import { Masthead, type Secao } from './Masthead';
import styles from './Pagina.module.css';

/** Moldura comum a todas as páginas: cabeçalho, conteúdo e rodapé. */
export function Pagina(props: {
  secao: Secao;
  onTrocarAba?: (aba: Aba) => void;
  children: ReactNode;
}) {
  return (
    <div className={styles.pagina}>
      <Masthead secao={props.secao} onTrocarAba={props.onTrocarAba} />
      {props.children}
      <footer className={styles.rodape}>
        Dados públicos do PNCP, atualizados de hora em hora. Confira sempre o edital oficial antes
        de enviar sua proposta.
      </footer>
    </div>
  );
}
