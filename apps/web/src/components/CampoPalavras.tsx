import { useId, useState, type KeyboardEvent } from 'react';
import styles from './EditorPerfil.module.css';

interface Props {
  palavras: string[];
  onMudar: (palavras: string[]) => void;
  erro?: string;
}

export const MAX_PALAVRAS = 30;

/** Adiciona sem repetir ("Limpeza" e "limpeza" contam como a mesma). */
export function juntarPalavras(atuais: string[], novas: string[]) {
  const vistas = new Set(atuais.map((p) => p.toLocaleLowerCase('pt-BR')));
  const resultado = [...atuais];
  for (const p of novas.map((n) => n.trim())) {
    const chave = p.toLocaleLowerCase('pt-BR');
    if (p.length >= 2 && !vistas.has(chave)) {
      vistas.add(chave);
      resultado.push(p);
    }
  }
  return resultado.slice(0, MAX_PALAVRAS);
}

/** Palavras viram "fichas": Enter ou vírgula confirma; Backspace no campo vazio apaga a última. */
export function CampoPalavras({ palavras, onMudar, erro }: Props) {
  const id = useId();
  const [texto, setTexto] = useState('');

  function confirmar() {
    if (!texto.trim()) return;
    onMudar(juntarPalavras(palavras, texto.split(',')));
    setTexto('');
  }

  function teclar(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      confirmar();
    } else if (e.key === 'Backspace' && texto === '' && palavras.length) {
      onMudar(palavras.slice(0, -1));
    }
  }

  return (
    <div className={styles.grupoCampo} data-erro={Boolean(erro)}>
      <label htmlFor={id} className={styles.rotulo}>
        Palavras-chave
      </label>
      <div className={styles.fichas}>
        {palavras.map((p) => (
          <span key={p} className={styles.ficha}>
            {p}
            <button
              type="button"
              aria-label={`Remover ${p}`}
              onClick={() => onMudar(palavras.filter((x) => x !== p))}
            >
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          className={styles.entradaFicha}
          placeholder={palavras.length ? 'Mais uma…' : 'Ex.: notebooks, material de limpeza'}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={teclar}
          onBlur={confirmar}
          aria-describedby={`${id}-ajuda`}
          disabled={palavras.length >= MAX_PALAVRAS}
        />
      </div>
      <span id={`${id}-ajuda`} className={erro ? styles.erroCampo : styles.dica}>
        {erro ??
          'Enter ou vírgula para adicionar. O edital precisa ter qualquer uma delas (não todas). Termos de 1 ou 2 palavras funcionam melhor.'}
      </span>
    </div>
  );
}
