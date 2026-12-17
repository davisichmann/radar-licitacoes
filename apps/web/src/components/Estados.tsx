import styles from './Estados.module.css';

export function Carregando() {
  return (
    <ul className={styles.esqueleto} aria-label="Carregando editais" aria-busy="true">
      {Array.from({ length: 5 }, (_, i) => (
        <li key={i}>
          <span />
          <span />
          <span />
        </li>
      ))}
    </ul>
  );
}

export function Vazio({ temBusca }: { temBusca: boolean }) {
  return (
    <div className={styles.aviso}>
      <p className={styles.titulo}>Nenhum edital aberto com esses critérios.</p>
      <p>
        {temBusca
          ? 'Tente palavras mais gerais (ex.: "limpeza" em vez de "detergente neutro 5 litros") ou remova algum filtro.'
          : 'Tente remover algum filtro de estado, modalidade ou valor.'}
      </p>
    </div>
  );
}

export function Erro({
  mensagem,
  onTentarDeNovo,
}: {
  mensagem: string;
  onTentarDeNovo: () => void;
}) {
  return (
    <div className={styles.aviso} role="alert">
      <p className={styles.titulo}>Não foi possível carregar os editais.</p>
      <p className={styles.detalhe}>{mensagem}</p>
      <button type="button" onClick={onTentarDeNovo}>
        Tentar de novo
      </button>
    </div>
  );
}
