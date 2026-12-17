import { useEffect, useState } from 'react';
import { BarraFiltros } from './components/BarraFiltros';
import { DetalheEdital } from './components/DetalheEdital';
import { Masthead } from './components/Masthead';
import { PainelPrazos } from './components/PainelPrazos';
import { ResultadosBusca } from './components/ResultadosBusca';
import { useDebounce } from './hooks/useDebounce';
import { useTotalAbertos } from './hooks/useEditais';
import { useEstadoNaUrl } from './hooks/useEstadoNaUrl';
import styles from './App.module.css';

export function App() {
  const [estado, atualizar] = useEstadoNaUrl();
  const [textoBusca, setTextoBusca] = useState(estado.q ?? '');
  const totalAbertos = useTotalAbertos();

  // O campo responde na hora; a busca só dispara quando a pessoa para de digitar.
  const q = useDebounce(textoBusca.trim(), 350) || undefined;
  const filtros = { ...estado, q, aba: undefined, edital: undefined };
  const abrirEdital = (id: number) => atualizar({ edital: id });

  // Efeito colateral (gravar na URL) fica no useEffect: a renderização deve ser pura.
  // Sem texto, "relevância" deixa de fazer sentido e a ordenação volta ao padrão.
  useEffect(() => {
    if (q === estado.q) return;
    atualizar({ q, ordenar: !q && estado.ordenar === 'relevancia' ? undefined : estado.ordenar });
  }, [q, estado.q, estado.ordenar, atualizar]);

  return (
    <div className={styles.pagina}>
      <Masthead
        totalAbertos={totalAbertos.data}
        aba={estado.aba}
        onTrocarAba={(aba) => atualizar({ aba })}
      />
      <BarraFiltros
        estado={estado}
        textoBusca={textoBusca}
        onTextoBusca={setTextoBusca}
        onMudar={atualizar}
      />
      <main>
        {estado.aba === 'prazos' ? (
          <PainelPrazos filtros={filtros} onAbrir={abrirEdital} />
        ) : (
          <ResultadosBusca filtros={filtros} onAbrir={abrirEdital} />
        )}
      </main>
      <DetalheEdital id={estado.edital ?? null} onFechar={() => atualizar({ edital: undefined })} />
      <footer className={styles.rodape}>
        Dados públicos do PNCP, atualizados de hora em hora. Confira sempre o edital oficial antes
        de enviar sua proposta.
      </footer>
    </div>
  );
}
