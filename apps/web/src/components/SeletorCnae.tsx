import { useId, useState, type KeyboardEvent } from 'react';
import type { Cnae } from '../api/perfis';
import { useDebounce } from '../hooks/useDebounce';
import { useBuscaCnaes } from '../hooks/usePerfis';
import { suavizarCaixaAlta } from '../lib/formatos';
import styles from './EditorPerfil.module.css';

interface Props {
  selecionados: Cnae[];
  onAdicionar: (cnae: Cnae) => void;
}

/**
 * Autocomplete de CNAE no padrão "combobox" do WAI-ARIA: o foco fica no input e as setas
 * movem um destaque na lista (aria-activedescendant). Assim funciona com teclado e leitor de tela.
 */
export function SeletorCnae({ selecionados, onAdicionar }: Props) {
  const id = useId();
  const [texto, setTexto] = useState('');
  const [aberto, setAberto] = useState(false);
  const [destaque, setDestaque] = useState(0);
  const termo = useDebounce(texto, 250);
  const busca = useBuscaCnaes(termo);

  const jaTem = new Set(selecionados.map((c) => c.codigo));
  const opcoes = (busca.data ?? []).filter((c) => !jaTem.has(c.codigo));
  const mostrarLista = aberto && texto.trim().length >= 2;

  function escolher(cnae: Cnae) {
    onAdicionar(cnae);
    setTexto('');
    setDestaque(0);
  }

  function teclar(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setAberto(true);
      setDestaque((d) => Math.min(d + 1, opcoes.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setDestaque((d) => Math.max(d - 1, 0));
    } else if (e.key === 'Enter' && mostrarLista && opcoes[destaque]) {
      e.preventDefault(); // não envia o formulário
      escolher(opcoes[destaque]);
    } else if (e.key === 'Escape') {
      setAberto(false);
    }
  }

  return (
    <div className={styles.combobox}>
      <label htmlFor={`${id}-input`} className={styles.rotulo}>
        CNAE da empresa <span className={styles.opcional}>opcional</span>
      </label>
      <input
        id={`${id}-input`}
        role="combobox"
        aria-expanded={mostrarLista}
        aria-controls={`${id}-lista`}
        aria-autocomplete="list"
        aria-activedescendant={
          mostrarLista && opcoes[destaque] ? `${id}-${opcoes[destaque].codigo}` : undefined
        }
        className={styles.entrada}
        placeholder="Código (4751-2/01) ou atividade (informática, limpeza…)"
        autoComplete="off"
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          setAberto(true);
          setDestaque(0);
        }}
        onFocus={() => setAberto(true)}
        onBlur={() => setAberto(false)}
        onKeyDown={teclar}
      />
      {mostrarLista && (
        <ul
          id={`${id}-lista`}
          role="listbox"
          aria-label="CNAEs encontrados"
          className={styles.opcoes}
        >
          {opcoes.map((c, i) => (
            <li
              key={c.codigo}
              id={`${id}-${c.codigo}`}
              role="option"
              aria-selected={i === destaque}
              // mousedown (e não click) para escolher antes do blur fechar a lista
              onMouseDown={(e) => {
                e.preventDefault();
                escolher(c);
              }}
              onMouseEnter={() => setDestaque(i)}
            >
              <span className={styles.codigo}>{c.codigoFormatado}</span>
              <span>{suavizarCaixaAlta(c.descricao)}</span>
            </li>
          ))}
          {busca.isFetched && opcoes.length === 0 && (
            <li className={styles.semOpcao}>Nenhum CNAE encontrado.</li>
          )}
        </ul>
      )}
    </div>
  );
}
