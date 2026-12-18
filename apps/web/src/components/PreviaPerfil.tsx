import { useState } from 'react';
import type { EditalResumo } from '../api/editais';
import type { DadosPerfil } from '../api/perfis';
import { useDebounce } from '../hooks/useDebounce';
import { usePrevia } from '../hooks/usePerfis';
import {
  diasAte,
  formatarMoedaCompacta,
  rotuloPrazo,
  suavizarCaixaAlta,
  urgencia,
} from '../lib/formatos';
import { DetalheEdital } from './DetalheEdital';
import styles from './EditorPerfil.module.css';

const numero = new Intl.NumberFormat('pt-BR');

/** Versão enxuta do item da busca, para caber na coluna estreita da prévia. */
function ItemPrevia({ edital, onAbrir }: { edital: EditalResumo; onAbrir: (id: number) => void }) {
  const dias = edital.dataEncerramentoProposta ? diasAte(edital.dataEncerramentoProposta) : null;
  const local = [edital.municipio, edital.uf].filter(Boolean).join(' · ');
  return (
    <li>
      <button type="button" className={styles.itemPrevia} onClick={() => onAbrir(edital.id)}>
        <span className={styles.itemTopo}>
          {dias !== null && (
            <span className={styles.itemPrazo} data-urgencia={urgencia(dias)}>
              {rotuloPrazo(dias)}
            </span>
          )}
          <span className={styles.itemValor}>
            {edital.valorEstimado === null
              ? 'valor sigiloso'
              : formatarMoedaCompacta(edital.valorEstimado)}
          </span>
        </span>
        <span className={styles.itemObjeto}>{suavizarCaixaAlta(edital.objeto)}</span>
        <span className={styles.itemLocal}>{local}</span>
      </button>
    </li>
  );
}

/**
 * Prévia ao vivo: a cada mudança (com debounce) pergunta à API quantos editais abertos casam
 * com o perfil. A regra é a mesma que os alertas vão usar, então o que aparece aqui é o que chega.
 */
export function PreviaPerfil({ dados }: { dados: DadosPerfil }) {
  const atrasado = useDebounce(dados, 500);
  const previa = usePrevia(atrasado);
  const [aberto, setAberto] = useState<number | null>(null);
  const semCriterio = dados.palavrasChave.length === 0 && dados.cnaes.length === 0;
  const atualizando = previa.isFetching || atrasado !== dados;

  return (
    <aside className={styles.previa} aria-label="Prévia do perfil" aria-busy={atualizando}>
      <p className={styles.previaRotulo}>Prévia · editais abertos agora</p>

      {semCriterio ? (
        <p className={styles.previaVazia}>
          Adicione uma palavra-chave ou um CNAE e veja aqui, na hora, os editais que este perfil
          encontraria.
        </p>
      ) : previa.isError ? (
        <p className={styles.erroCampo} role="alert">
          {previa.error.message}
        </p>
      ) : previa.data ? (
        <>
          <p className={styles.previaTotal} data-atualizando={atualizando} aria-live="polite">
            <span className={styles.previaNumero}>{numero.format(previa.data.total)}</span>
            {previa.data.total === 1 ? ' edital casa' : ' editais casam'} com este perfil
          </p>
          {previa.data.total === 0 ? (
            <p className={styles.previaVazia}>
              Nenhum por enquanto. Tente termos mais gerais, mais estados ou uma faixa de valor
              maior.
            </p>
          ) : (
            <ul className={styles.previaLista}>
              {previa.data.itens.map((e) => (
                <ItemPrevia key={e.id} edital={e} onAbrir={setAberto} />
              ))}
            </ul>
          )}
          {previa.data.total > previa.data.itens.length && (
            <p className={styles.dica}>Mostrando os {previa.data.itens.length} mais relevantes.</p>
          )}
        </>
      ) : (
        <p className={styles.previaVazia}>Calculando…</p>
      )}

      <DetalheEdital id={aberto} onFechar={() => setAberto(null)} />
    </aside>
  );
}
