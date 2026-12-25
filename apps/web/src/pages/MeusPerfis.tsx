import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { MODALIDADES } from '../api/editais';
import type { Perfil } from '../api/perfis';
import { Pagina } from '../components/Pagina';
import { useResumoNovidades } from '../hooks/useNovidades';
import { useExcluirPerfil, usePerfis } from '../hooks/usePerfis';
import { formatarMoedaCompacta } from '../lib/formatos';
import styles from './MeusPerfis.module.css';

function faixaDeValor(p: Perfil) {
  if (p.valorMinimo === null && p.valorMaximo === null) return 'Qualquer valor';
  if (p.valorMaximo === null) return `A partir de ${formatarMoedaCompacta(p.valorMinimo!)}`;
  if (p.valorMinimo === null) return `Até ${formatarMoedaCompacta(p.valorMaximo)}`;
  return `${formatarMoedaCompacta(p.valorMinimo)} a ${formatarMoedaCompacta(p.valorMaximo)}`;
}

function CartaoPerfil({ perfil, indice }: { perfil: Perfil; indice: number }) {
  const excluir = useExcluirPerfil();
  const novidades = useResumoNovidades().data?.perfis.find((p) => p.id === perfil.id);
  const termos = [...perfil.palavrasChave, ...perfil.cnaes.map((c) => `CNAE ${c.codigoFormatado}`)];
  const modalidades = perfil.modalidades.length
    ? perfil.modalidades.map((id) => MODALIDADES.find((m) => m.id === id)?.nome ?? id).join(', ')
    : 'Todas as modalidades';

  function confirmarExclusao() {
    if (window.confirm(`Excluir o perfil "${perfil.nome}"? Os alertas dele param de chegar.`)) {
      excluir.mutate(perfil.id);
    }
  }

  return (
    <li
      className={styles.cartao}
      data-ativo={perfil.ativo}
      style={{ '--i': indice } as CSSProperties}
    >
      <div className={styles.cabeca}>
        <h3 className={styles.nome}>{perfil.nome}</h3>
        {!perfil.ativo && <span className={styles.pausado}>Pausado</span>}
      </div>

      <ul className={styles.termos} aria-label="Termos buscados">
        {termos.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>

      <dl className={styles.ficha}>
        <div>
          <dt>Onde</dt>
          <dd>{perfil.ufs.length ? perfil.ufs.join(' · ') : 'Todo o Brasil'}</dd>
        </div>
        <div>
          <dt>Valor</dt>
          <dd>{faixaDeValor(perfil)}</dd>
        </div>
        <div>
          <dt>Modalidades</dt>
          <dd>{modalidades}</dd>
        </div>
        <div>
          <dt>Alertas</dt>
          <dd>{perfil.alertaEmail ? 'E-mail diário' : 'Desligados'}</dd>
        </div>
      </dl>

      <div className={styles.acoes}>
        <Link to={`/novidades?perfil=${perfil.id}`} className={styles.editar}>
          Novidades
          {novidades && novidades.naoVistas > 0 && (
            <span className={styles.novas}> · {novidades.naoVistas} novas</span>
          )}
        </Link>
        <Link to={`/perfis/${perfil.id}`} className={styles.editar}>
          Editar
        </Link>
        <button
          type="button"
          className={styles.excluir}
          onClick={confirmarExclusao}
          disabled={excluir.isPending}
        >
          {excluir.isPending ? 'Excluindo…' : 'Excluir'}
        </button>
      </div>
    </li>
  );
}

export function MeusPerfis() {
  const perfis = usePerfis();

  return (
    <Pagina secao="perfis">
      <main className={styles.pagina}>
        <header className={styles.topo}>
          <div>
            <h2 className={styles.titulo}>Meus perfis</h2>
            <p className={styles.subtitulo}>
              Cada perfil é uma busca salva: o que sua empresa vende, onde e em que faixa de valor.
              É com eles que o Radar monta seus alertas.
            </p>
          </div>
          {perfis.data && perfis.data.length > 0 && (
            <Link to="/perfis/novo" className={styles.novo}>
              + Novo perfil
            </Link>
          )}
        </header>

        {perfis.isPending && <p className={styles.carregando}>Carregando perfis…</p>}
        {perfis.isError && (
          <p className={styles.erro} role="alert">
            Não foi possível carregar seus perfis: {perfis.error.message}
          </p>
        )}

        {perfis.data?.length === 0 && (
          <div className={styles.vazio}>
            <p className={styles.vazioTitulo}>Você ainda não tem nenhum perfil.</p>
            <p>
              Comece pelo que sua empresa vende. Se souber o CNAE, o Radar sugere as palavras que
              costumam aparecer nos editais.
            </p>
            <Link to="/perfis/novo" className={styles.novo}>
              Criar o primeiro perfil
            </Link>
          </div>
        )}

        {perfis.data && perfis.data.length > 0 && (
          <ul className={styles.lista}>
            {perfis.data.map((p, i) => (
              <CartaoPerfil key={p.id} perfil={p} indice={i} />
            ))}
          </ul>
        )}
      </main>
    </Pagina>
  );
}
