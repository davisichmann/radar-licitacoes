import { Link, useNavigate } from 'react-router';
import { useTotalAbertos } from '../hooks/useEditais';
import { useResumoNovidades } from '../hooks/useNovidades';
import { useSalvosUrgentes } from '../hooks/useSalvos';
import { useSair, useSessao } from '../hooks/useSessao';
import { formatarDataPorExtenso } from '../lib/formatos';
import type { Aba } from '../hooks/useEstadoNaUrl';
import styles from './Masthead.module.css';

export type Secao = Aba | 'novidades' | 'acompanhando' | 'perfis' | 'conta';

interface Props {
  secao: Secao;
  /** Na tela de busca, trocar de aba só muda o estado; nas outras páginas, navega. */
  onTrocarAba?: (aba: Aba) => void;
}

const numero = new Intl.NumberFormat('pt-BR');

export function Masthead({ secao, onTrocarAba }: Props) {
  const navegar = useNavigate();
  const totalAbertos = useTotalAbertos().data;
  const naoVistas = useResumoNovidades().data?.naoVistas ?? 0;
  const urgentes = useSalvosUrgentes();
  const irPara = (aba: Aba) =>
    onTrocarAba ? onTrocarAba(aba) : navegar(aba === 'prazos' ? '/?aba=prazos' : '/');

  return (
    <header className={styles.masthead}>
      <div className={styles.linhaEdicao}>
        <span>Edição de {formatarDataPorExtenso(new Date())}</span>
        <span className={styles.fonte}>Fonte: Portal Nacional de Contratações Públicas</span>
      </div>

      <div className={styles.titulo}>
        <h1>
          <Link to="/" className={styles.marca}>
            Radar <em>de</em> Licitações
          </Link>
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

      <div className={styles.barraNavegacao}>
        <nav className={styles.abas} aria-label="Seções">
          <button type="button" aria-current={secao === 'busca'} onClick={() => irPara('busca')}>
            Busca
          </button>
          <button type="button" aria-current={secao === 'prazos'} onClick={() => irPara('prazos')}>
            Painel de prazos
          </button>
          <button
            type="button"
            aria-current={secao === 'novidades'}
            onClick={() => navegar('/novidades')}
          >
            Novidades
            {naoVistas > 0 && (
              <span className={styles.contagem} aria-label={`, ${naoVistas} não vistas`}>
                {naoVistas > 99 ? '99+' : naoVistas}
              </span>
            )}
          </button>
          <button
            type="button"
            aria-current={secao === 'acompanhando'}
            onClick={() => navegar('/acompanhando')}
          >
            Acompanhando
            {urgentes > 0 && (
              <span
                className={styles.contagem}
                aria-label={`, ${urgentes} ${urgentes === 1 ? 'encerra' : 'encerram'} até amanhã`}
              >
                {urgentes}
              </span>
            )}
          </button>
          <button
            type="button"
            aria-current={secao === 'perfis'}
            onClick={() => navegar('/perfis')}
          >
            Meus perfis
          </button>
        </nav>
        <Conta />
      </div>
    </header>
  );
}

function Conta() {
  const sessao = useSessao();
  const sair = useSair();
  const navegar = useNavigate();

  if (sessao.isPending) return <span className={styles.conta} />;
  if (!sessao.data) {
    return (
      <span className={styles.conta}>
        <Link to="/entrar">Entrar</Link>
        <Link to="/criar-conta" className={styles.destaque}>
          Criar conta
        </Link>
      </span>
    );
  }
  return (
    <span className={styles.conta}>
      <span className={styles.nome}>{sessao.data.nome}</span>
      <button
        type="button"
        onClick={() => sair.mutate(undefined, { onSuccess: () => navegar('/') })}
      >
        Sair
      </button>
    </span>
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
