import { MODALIDADES, UFS, type Ordenacao } from '../api/editais';
import type { EstadoTela } from '../hooks/useEstadoNaUrl';
import styles from './BarraFiltros.module.css';

interface Props {
  estado: EstadoTela;
  textoBusca: string;
  onTextoBusca: (texto: string) => void;
  onMudar: (parcial: Partial<EstadoTela>) => void;
}

const ORDENACOES: Array<{ valor: Ordenacao; rotulo: string }> = [
  { valor: 'relevancia', rotulo: 'Relevância' },
  { valor: 'prazo', rotulo: 'Prazo mais próximo' },
  { valor: 'publicacao', rotulo: 'Mais recentes' },
  { valor: 'valor', rotulo: 'Maior valor' },
];

function alternar<T>(lista: T[] | undefined, item: T): T[] | undefined {
  const atual = lista ?? [];
  const nova = atual.includes(item) ? atual.filter((x) => x !== item) : [...atual, item];
  return nova.length ? nova : undefined;
}

function lerValor(texto: string) {
  const n = Number(texto.replace(/\./g, '').replace(',', '.'));
  return texto.trim() === '' || !Number.isFinite(n) ? undefined : n;
}

export function BarraFiltros({ estado, textoBusca, onTextoBusca, onMudar }: Props) {
  const temFiltro = Boolean(
    estado.uf?.length ||
    estado.modalidade?.length ||
    estado.valorMin !== undefined ||
    estado.valorMax !== undefined,
  );

  return (
    <section className={styles.barra} aria-label="Filtros">
      <label className={styles.busca}>
        <span className="sr-only">Buscar editais</span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="M15.5 15.5 21 21" />
        </svg>
        <input
          type="search"
          value={textoBusca}
          onChange={(e) => onTextoBusca(e.target.value)}
          placeholder='O que sua empresa vende? Ex.: material de limpeza, "merenda escolar", pneus -recapagem'
          autoComplete="off"
        />
      </label>

      <div className={styles.linha}>
        <fieldset className={styles.modalidades}>
          <legend>Modalidade</legend>
          {MODALIDADES.map((m) => (
            <label key={m.id} className={styles.chip}>
              <input
                type="checkbox"
                checked={estado.modalidade?.includes(m.id) ?? false}
                onChange={() => onMudar({ modalidade: alternar(estado.modalidade, m.id) })}
              />
              <span>{m.nome}</span>
            </label>
          ))}
        </fieldset>
      </div>

      <div className={styles.linha}>
        <details className={styles.ufs}>
          <summary>
            Estados{' '}
            <span className={styles.resumo}>
              {estado.uf?.length ? estado.uf.join(', ') : 'todo o Brasil'}
            </span>
          </summary>
          <div className={styles.gradeUfs}>
            {UFS.map((uf) => (
              <label key={uf} className={styles.uf}>
                <input
                  type="checkbox"
                  checked={estado.uf?.includes(uf) ?? false}
                  onChange={() => onMudar({ uf: alternar(estado.uf, uf) })}
                />
                <span>{uf}</span>
              </label>
            ))}
          </div>
        </details>

        <div className={styles.valores}>
          <label>
            <span>Valor de</span>
            <input
              inputMode="numeric"
              placeholder="R$ 0"
              key={`min-${estado.valorMin ?? ''}`}
              defaultValue={estado.valorMin ?? ''}
              onBlur={(e) => onMudar({ valorMin: lerValor(e.target.value) })}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          </label>
          <label>
            <span>até</span>
            <input
              inputMode="numeric"
              placeholder="sem limite"
              key={`max-${estado.valorMax ?? ''}`}
              defaultValue={estado.valorMax ?? ''}
              onBlur={(e) => onMudar({ valorMax: lerValor(e.target.value) })}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          </label>
        </div>

        {estado.aba === 'busca' && (
          <label className={styles.ordenar}>
            <span>Ordenar por</span>
            <select
              value={estado.ordenar ?? (estado.q ? 'relevancia' : 'prazo')}
              onChange={(e) => onMudar({ ordenar: e.target.value as Ordenacao })}
            >
              {ORDENACOES.filter((o) => o.valor !== 'relevancia' || estado.q).map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </select>
          </label>
        )}

        {temFiltro && (
          <button
            type="button"
            className={styles.limpar}
            onClick={() =>
              onMudar({
                uf: undefined,
                modalidade: undefined,
                valorMin: undefined,
                valorMax: undefined,
              })
            }
          >
            Limpar filtros
          </button>
        )}
      </div>
    </section>
  );
}
