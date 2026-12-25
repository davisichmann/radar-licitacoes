import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { Novidade, ResumoNovidades } from '../api/novidades';
import { DetalheEdital } from '../components/DetalheEdital';
import { Carregando, Erro } from '../components/Estados';
import { ItemEdital } from '../components/ItemEdital';
import { Pagina } from '../components/Pagina';
import { MaisResultados } from '../components/ResultadosBusca';
import { useMarcarVistas, useNovidades, useResumoNovidades } from '../hooks/useNovidades';
import styles from './Novidades.module.css';

const numero = new Intl.NumberFormat('pt-BR');

/** "Todos" + um botão por perfil. O perfil escolhido fica na URL (?perfil=3): dá para mandar o link. */
function FiltroPerfis(props: {
  resumo: ResumoNovidades;
  perfilId: number | null;
  onEscolher: (id: number | null) => void;
}) {
  const opcoes = [
    { id: null, nome: 'Todos os perfis', naoVistas: props.resumo.naoVistas, ativo: true },
    ...props.resumo.perfis,
  ];
  return (
    <div className={styles.filtros} role="group" aria-label="Filtrar por perfil">
      {opcoes.map((o) => (
        <button
          key={o.id ?? 'todos'}
          type="button"
          aria-pressed={props.perfilId === o.id}
          data-pausado={!o.ativo}
          onClick={() => props.onEscolher(o.id)}
        >
          {o.nome}
          {o.naoVistas > 0 && (
            <span className={styles.contagem} aria-label={`${o.naoVistas} não vistas`}>
              {numero.format(o.naoVistas)}
            </span>
          )}
          {!o.ativo && <span className="sr-only"> (pausado)</span>}
        </button>
      ))}
    </div>
  );
}

function Lista(props: {
  perfilId: number | null;
  pausado: boolean;
  onAbrir: (n: Novidade) => void;
}) {
  const consulta = useNovidades(props.perfilId);

  if (consulta.isPending) return <Carregando />;
  if (consulta.isError)
    return <Erro mensagem={consulta.error.message} onTentarDeNovo={() => consulta.refetch()} />;

  const itens = consulta.data.pages.flatMap((p) => p.itens);
  const total = consulta.data.pages[0]?.total ?? 0;
  if (!itens.length)
    return (
      <div className={styles.vazio}>
        <p className={styles.vazioTitulo}>Nada novo por enquanto.</p>
        <p>
          {props.pausado
            ? 'Este perfil está pausado: ele não recebe editais novos até ser reativado.'
            : 'O Radar procura editais novos de hora em hora. Assim que algum casar com seus perfis, ele aparece aqui.'}
        </p>
      </div>
    );

  return (
    <section aria-label="Novidades" data-atualizando={consulta.isPlaceholderData}>
      <ol className={styles.lista}>
        {itens.map((n, i) => (
          <ItemEdital
            key={n.id}
            edital={n}
            indice={i}
            novo={n.novo}
            // Filtrando por um perfil, repetir o nome dele em cada item seria ruído.
            perfis={props.perfilId === null ? n.perfis.map((p) => p.nome) : undefined}
            onAbrir={() => props.onAbrir(n)}
          />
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

export function Novidades() {
  const [params, setParams] = useSearchParams();
  const perfilNaUrl = Number(params.get('perfil'));
  const resumo = useResumoNovidades();
  const marcar = useMarcarVistas();
  const [aberto, setAberto] = useState<number | null>(null);

  // Perfil da URL que não existe (excluído, link velho) cai em "todos".
  const perfil = resumo.data?.perfis.find((p) => p.id === perfilNaUrl) ?? null;
  const perfilId = perfil?.id ?? null;
  const naoVistas = perfil ? perfil.naoVistas : (resumo.data?.naoVistas ?? 0);

  function escolher(id: number | null) {
    setParams(id === null ? {} : { perfil: String(id) }, { replace: true });
  }

  function abrir(n: Novidade) {
    setAberto(n.id);
    if (n.novo) marcar.mutate({ editalId: n.id });
  }

  return (
    <Pagina secao="novidades">
      <main className={styles.pagina}>
        <header className={styles.topo}>
          <div>
            <h2 className={styles.titulo}>
              Novidades
              {resumo.data && (
                <span className={styles.totalNovas}>
                  {naoVistas === 0
                    ? 'tudo visto'
                    : `${numero.format(naoVistas)} ${naoVistas === 1 ? 'nova' : 'novas'}`}
                </span>
              )}
            </h2>
            <p className={styles.subtitulo}>
              Editais abertos que o Radar encontrou para os seus perfis. A busca roda de hora em
              hora; os que você ainda não abriu aparecem primeiro.
            </p>
          </div>
          {naoVistas > 0 && (
            <button
              type="button"
              className={styles.marcarTodas}
              disabled={marcar.isPending}
              onClick={() => marcar.mutate(perfilId === null ? {} : { perfilId })}
            >
              {perfil ? 'Marcar as deste perfil como vistas' : 'Marcar todas como vistas'}
            </button>
          )}
        </header>

        {resumo.isPending && <Carregando />}
        {resumo.isError && (
          <Erro mensagem={resumo.error.message} onTentarDeNovo={() => resumo.refetch()} />
        )}

        {resumo.data?.perfis.length === 0 && (
          <div className={styles.vazio}>
            <p className={styles.vazioTitulo}>Você ainda não tem nenhum perfil.</p>
            <p>
              As novidades vêm dos perfis: diga o que sua empresa vende e o Radar passa a procurar
              por você, de hora em hora.
            </p>
            <Link to="/perfis/novo" className={styles.criar}>
              Criar o primeiro perfil
            </Link>
          </div>
        )}

        {resumo.data && resumo.data.perfis.length > 0 && (
          <>
            <FiltroPerfis resumo={resumo.data} perfilId={perfilId} onEscolher={escolher} />
            <Lista perfilId={perfilId} pausado={perfil ? !perfil.ativo : false} onAbrir={abrir} />
          </>
        )}
      </main>
      <DetalheEdital id={aberto} onFechar={() => setAberto(null)} />
    </Pagina>
  );
}
