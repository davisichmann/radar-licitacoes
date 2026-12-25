import { useNavigate } from 'react-router';
import type { EditalResumo } from '../api/editais';
import { useAlternarSalvo, useEstaSalvo } from '../hooks/useSalvos';
import { useSessao } from '../hooks/useSessao';
import styles from './BotaoAcompanhar.module.css';

/**
 * "Acompanhar" na gaveta do edital. É um botão de alternância: aria-pressed diz ao leitor
 * de tela se está ligado, sem depender do texto ou da estrela.
 * Sem login, leva para entrar e depois devolve a pessoa a este mesmo edital.
 */
export function BotaoAcompanhar({ edital }: { edital: EditalResumo }) {
  const sessao = useSessao();
  const navegar = useNavigate();
  const salvo = useEstaSalvo(edital.id);
  const alternar = useAlternarSalvo();

  if (!sessao.data) {
    // A URL é lida na hora do clique, direto do navegador: a busca grava o edital aberto
    // (?edital=12) com history.replaceState, por fora do React Router, e o useLocation
    // não enxerga essa mudança.
    const entrar = () => {
      const voltar = encodeURIComponent(window.location.pathname + window.location.search);
      navegar(`/entrar?voltar=${voltar}`);
    };
    return (
      <button type="button" className={styles.botao} onClick={entrar}>
        ☆ Entre para acompanhar
      </button>
    );
  }

  return (
    <span className={styles.envoltorio}>
      <button
        type="button"
        className={styles.botao}
        aria-pressed={salvo}
        onClick={() => alternar.mutate({ edital, salvar: !salvo })}
      >
        <span aria-hidden="true">{salvo ? '★' : '☆'}</span> {salvo ? 'Acompanhando' : 'Acompanhar'}
      </button>
      {alternar.isError && (
        <span className={styles.erro} role="alert">
          {alternar.error.message}
        </span>
      )}
    </span>
  );
}
