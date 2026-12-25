import { useEffect, useRef } from 'react';
import { useEdital } from '../hooks/useEditais';
import {
  formatarCnpj,
  formatarData,
  formatarDataHora,
  formatarMoeda,
  suavizarCaixaAlta,
} from '../lib/formatos';
import { BotaoAcompanhar } from './BotaoAcompanhar';
import { Erro } from './Estados';
import { Prazo } from './Prazo';
import styles from './DetalheEdital.module.css';

interface Props {
  id: number | null;
  onFechar: () => void;
}

/**
 * Gaveta lateral com o detalhe. Usa o elemento nativo <dialog>: com showModal() o
 * navegador já cuida de prender o foco dentro dele, fechar com Esc e escurecer o fundo.
 */
export function DetalheEdital({ id, onFechar }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const consulta = useEdital(id);

  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (id !== null && !d.open) d.showModal?.();
    if (id === null && d.open) d.close?.();
  }, [id]);

  const e = consulta.data;

  return (
    <dialog
      ref={dialogo}
      className={styles.gaveta}
      onClose={onFechar}
      onClick={(ev) => ev.target === dialogo.current && onFechar()} // clique fora fecha
      aria-labelledby="detalhe-titulo"
    >
      <div className={styles.conteudo}>
        <button type="button" className={styles.fechar} onClick={onFechar} aria-label="Fechar">
          ×
        </button>

        {consulta.isPending && id !== null && (
          <p className={styles.carregando}>Carregando edital…</p>
        )}
        {consulta.isError && (
          <Erro mensagem={consulta.error.message} onTentarDeNovo={() => consulta.refetch()} />
        )}

        {e && (
          <article>
            <p className={styles.sobretitulo}>
              {e.modalidade.nome} · {e.situacao}
            </p>
            <h2 id="detalhe-titulo" className={styles.titulo}>
              {suavizarCaixaAlta(e.objeto)}
            </h2>

            <div className={styles.destaques}>
              <Prazo encerramento={e.dataEncerramentoProposta} />
              <div className={styles.valor}>
                <span>Valor estimado</span>
                <strong>
                  {e.valorEstimado === null ? 'Sigiloso' : formatarMoeda(e.valorEstimado)}
                </strong>
              </div>
            </div>

            <dl className={styles.ficha}>
              <dt>Órgão</dt>
              <dd>{e.orgao.razaoSocial}</dd>
              <dt>CNPJ</dt>
              <dd className={styles.mono}>{formatarCnpj(e.orgao.cnpj)}</dd>
              {e.unidade && (
                <>
                  <dt>Unidade</dt>
                  <dd>{e.unidade}</dd>
                </>
              )}
              <dt>Local</dt>
              <dd>{[e.municipio, e.uf].filter(Boolean).join(' – ')}</dd>
              <dt>Registro de preços</dt>
              <dd>{e.srp ? 'Sim (SRP)' : 'Não'}</dd>
              <dt>Publicado em</dt>
              <dd className={styles.mono}>{formatarData(e.dataPublicacao)}</dd>
              {e.dataAberturaProposta && (
                <>
                  <dt>Propostas a partir de</dt>
                  <dd className={styles.mono}>{formatarDataHora(e.dataAberturaProposta)}</dd>
                </>
              )}
              {e.dataEncerramentoProposta && (
                <>
                  <dt>Propostas até</dt>
                  <dd className={styles.mono}>{formatarDataHora(e.dataEncerramentoProposta)}</dd>
                </>
              )}
              <dt>Nº de controle PNCP</dt>
              <dd className={styles.mono}>{e.numeroControlePncp}</dd>
            </dl>

            {e.informacaoComplementar && (
              <section className={styles.complemento}>
                <h3>Informação complementar</h3>
                <p>{e.informacaoComplementar}</p>
              </section>
            )}

            <div className={styles.acoes}>
              <a
                href={e.linkPncp}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.primaria}
              >
                Ver edital no PNCP ↗
              </a>
              <BotaoAcompanhar edital={e} />
              {e.linkSistemaOrigem && (
                <a href={e.linkSistemaOrigem} target="_blank" rel="noopener noreferrer">
                  Sistema de origem ↗
                </a>
              )}
            </div>
          </article>
        )}
      </div>
    </dialog>
  );
}
