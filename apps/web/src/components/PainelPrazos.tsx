import type { EditalResumo, Filtros } from '../api/editais';
import { useEditais } from '../hooks/useEditais';
import { diasAte } from '../lib/formatos';
import { Carregando, Erro, Vazio } from './Estados';
import { ItemEdital } from './ItemEdital';
import { MaisResultados } from './ResultadosBusca';
import styles from './Resultados.module.css';

interface Props {
  filtros: Filtros;
  onAbrir: (id: number) => void;
}

const FAIXAS = [
  { id: 'hoje', titulo: 'Encerram hoje', ate: 0 },
  { id: 'amanha', titulo: 'Encerram amanhã', ate: 1 },
  { id: 'semana', titulo: 'Nos próximos 7 dias', ate: 7 },
  { id: 'quinzena', titulo: 'Até 15 dias', ate: 15 },
  { id: 'depois', titulo: 'Mais adiante', ate: Infinity },
] as const;

/** Distribui os editais (já ordenados por prazo) nas faixas de urgência. */
export function agruparPorPrazo(editais: EditalResumo[], agora = new Date()) {
  const grupos = FAIXAS.map((f) => ({ ...f, editais: [] as EditalResumo[] }));
  for (const e of editais) {
    if (!e.dataEncerramentoProposta) continue;
    const dias = diasAte(e.dataEncerramentoProposta, agora);
    grupos.find((g) => dias <= g.ate)?.editais.push(e);
  }
  return grupos.filter((g) => g.editais.length);
}

export function PainelPrazos({ filtros, onAbrir }: Props) {
  // O painel ignora a ordenação escolhida: aqui é sempre pelo prazo mais próximo.
  const consulta = useEditais({ ...filtros, ordenar: 'prazo' });

  if (consulta.isPending) return <Carregando />;
  if (consulta.isError)
    return <Erro mensagem={consulta.error.message} onTentarDeNovo={() => consulta.refetch()} />;

  const itens = consulta.data.pages.flatMap((p) => p.itens);
  const total = consulta.data.pages[0]?.total ?? 0;
  if (!itens.length) return <Vazio temBusca={Boolean(filtros.q)} />;

  let indice = 0;
  return (
    <section aria-label="Painel de prazos" data-atualizando={consulta.isPlaceholderData}>
      {agruparPorPrazo(itens).map((grupo) => (
        <section
          key={grupo.id}
          className={styles.grupo}
          data-faixa={grupo.id}
          aria-labelledby={`faixa-${grupo.id}`}
        >
          <h2 id={`faixa-${grupo.id}`} className={styles.tituloGrupo}>
            {grupo.titulo}
            <span>{grupo.editais.length}</span>
          </h2>
          <ol className={styles.lista}>
            {grupo.editais.map((edital) => (
              <ItemEdital
                key={edital.id}
                edital={edital}
                indice={indice++}
                compacto
                onAbrir={onAbrir}
              />
            ))}
          </ol>
        </section>
      ))}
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
