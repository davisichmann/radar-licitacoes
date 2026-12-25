import { useState } from 'react';
import { Link } from 'react-router';
import { DetalheEdital } from '../components/DetalheEdital';
import { Carregando, Erro } from '../components/Estados';
import { ItemEdital } from '../components/ItemEdital';
import { Pagina } from '../components/Pagina';
import { agruparPorPrazo } from '../components/PainelPrazos';
import { useRemoverEncerrados, useSalvos } from '../hooks/useSalvos';
import resultados from '../components/Resultados.module.css';
// O cabeçalho e o aviso de "vazio" são os mesmos da tela de Novidades.
import styles from './Novidades.module.css';

const numero = new Intl.NumberFormat('pt-BR');

/**
 * Os editais que a empresa decidiu acompanhar, agrupados pela urgência do prazo
 * (os mesmos grupos do Painel de prazos). Os que não recebem mais proposta ficam
 * num bloco à parte, no fim, com um botão para limpar.
 */
export function Acompanhando() {
  const salvos = useSalvos();
  const limpar = useRemoverEncerrados();
  const [aberto, setAberto] = useState<number | null>(null);

  const abertos = salvos.data?.filter((s) => s.recebendoPropostas) ?? [];
  const encerrados = salvos.data?.filter((s) => !s.recebendoPropostas) ?? [];
  let indice = 0;

  return (
    <Pagina secao="acompanhando">
      <main className={styles.pagina}>
        <header className={styles.topo}>
          <div>
            <h2 className={styles.titulo}>
              Acompanhando
              {salvos.data && (
                <span className={styles.totalNovas}>
                  {numero.format(abertos.length)} recebendo propostas
                </span>
              )}
            </h2>
            <p className={styles.subtitulo}>
              Os editais que você marcou para disputar, do prazo mais curto ao mais longo. Para
              acompanhar um edital, abra-o e clique em “Acompanhar”.
            </p>
          </div>
        </header>

        {salvos.isPending && <Carregando />}
        {salvos.isError && (
          <Erro mensagem={salvos.error.message} onTentarDeNovo={() => salvos.refetch()} />
        )}

        {salvos.data?.length === 0 && (
          <div className={styles.vazio}>
            <p className={styles.vazioTitulo}>Você ainda não acompanha nenhum edital.</p>
            <p>
              Encontrou um edital que vale a pena disputar? Abra-o na busca ou nas novidades e
              clique em “☆ Acompanhar”. Ele passa a aparecer aqui, com a contagem regressiva do
              prazo.
            </p>
            <Link to="/" className={styles.criar}>
              Ir para a busca
            </Link>
          </div>
        )}

        {agruparPorPrazo(abertos).map((grupo) => (
          <section
            key={grupo.id}
            className={resultados.grupo}
            data-faixa={grupo.id}
            aria-labelledby={`faixa-${grupo.id}`}
          >
            <h3 id={`faixa-${grupo.id}`} className={resultados.tituloGrupo}>
              {grupo.titulo}
              <span>{grupo.editais.length}</span>
            </h3>
            <ol className={resultados.lista}>
              {grupo.editais.map((e) => (
                <ItemEdital key={e.id} edital={e} indice={indice++} compacto onAbrir={setAberto} />
              ))}
            </ol>
          </section>
        ))}

        {encerrados.length > 0 && (
          <section
            className={resultados.grupo}
            data-faixa="encerrados"
            aria-labelledby="faixa-encerrados"
          >
            <h3 id="faixa-encerrados" className={resultados.tituloGrupo}>
              Não recebem mais propostas
              <span>{encerrados.length}</span>
              <button
                type="button"
                className={styles.limpar}
                disabled={limpar.isPending}
                onClick={() => limpar.mutate()}
              >
                {limpar.isPending ? 'Removendo…' : 'Remover todos'}
              </button>
            </h3>
            <ol className={resultados.lista}>
              {encerrados.map((e) => (
                <ItemEdital key={e.id} edital={e} indice={indice++} compacto onAbrir={setAberto} />
              ))}
            </ol>
          </section>
        )}
      </main>
      <DetalheEdital id={aberto} onFechar={() => setAberto(null)} />
    </Pagina>
  );
}
