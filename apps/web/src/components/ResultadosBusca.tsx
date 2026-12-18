import type { Filtros } from '../api/editais';
import { useEditais } from '../hooks/useEditais';
import { Carregando, Erro, Vazio } from './Estados';
import { ItemEdital } from './ItemEdital';
import styles from './Resultados.module.css';

interface Props {
  filtros: Filtros;
  onAbrir: (id: number) => void;
}

const numero = new Intl.NumberFormat('pt-BR');

export function ResultadosBusca({ filtros, onAbrir }: Props) {
  const consulta = useEditais(filtros);

  if (consulta.isPending) return <Carregando />;
  if (consulta.isError)
    return <Erro mensagem={consulta.error.message} onTentarDeNovo={() => consulta.refetch()} />;

  const itens = consulta.data.pages.flatMap((p) => p.itens);
  const total = consulta.data.pages[0]?.total ?? 0;
  if (!itens.length) return <Vazio temBusca={Boolean(filtros.q)} />;

  return (
    <section aria-label="Resultados" data-atualizando={consulta.isPlaceholderData}>
      <p className={styles.resumo} aria-live="polite">
        <strong>{numero.format(total)}</strong> {total === 1 ? 'edital aberto' : 'editais abertos'}
        {filtros.q && (
          <>
            {' '}
            para <em>“{filtros.q}”</em>
          </>
        )}
      </p>
      <ol className={styles.lista}>
        {itens.map((edital, i) => (
          <ItemEdital key={edital.id} edital={edital} indice={i} onAbrir={onAbrir} />
        ))}
      </ol>
      <MaisResultados
        carregados={itens.length}
        total={total}
        temMais={consulta.hasNextPage}
        carregando={consulta.isFetchingNextPage}
        onCarregar={() => consulta.fetchNextPage()}
      />
    </section>
  );
}

export function MaisResultados(props: {
  carregados: number;
  total: number;
  temMais: boolean;
  carregando: boolean;
  onCarregar: () => void;
}) {
  return (
    <div className={styles.mais}>
      <span>
        {numero.format(props.carregados)} de {numero.format(props.total)}
      </span>
      {props.temMais && (
        <button type="button" onClick={props.onCarregar} disabled={props.carregando}>
          {props.carregando ? 'Carregando…' : 'Carregar mais'}
        </button>
      )}
    </div>
  );
}
