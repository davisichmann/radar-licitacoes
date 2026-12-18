import { useId, type InputHTMLAttributes } from 'react';
import styles from '../pages/Formulario.module.css';

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  rotulo: string;
  dica?: string;
  erro?: string;
}

/** Campo com rótulo, dica e erro ligados por id: leitores de tela anunciam tudo junto. */
export function CampoTexto({ rotulo, dica, erro, ...input }: Props) {
  const id = useId();
  const idAjuda = `${id}-ajuda`;
  return (
    <div className={styles.campo} data-erro={Boolean(erro)}>
      <label htmlFor={id} className={styles.rotulo}>
        {rotulo}
      </label>
      <input
        id={id}
        aria-invalid={Boolean(erro)}
        aria-describedby={dica || erro ? idAjuda : undefined}
        {...input}
      />
      {(erro || dica) && (
        <span id={idAjuda} className={erro ? styles.erroCampo : styles.dica}>
          {erro ?? dica}
        </span>
      )}
    </div>
  );
}
