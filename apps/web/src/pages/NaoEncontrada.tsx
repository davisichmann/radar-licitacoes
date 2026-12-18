import { Link } from 'react-router';
import { Pagina } from '../components/Pagina';
import styles from './Formulario.module.css';

export function NaoEncontrada() {
  return (
    <Pagina secao="conta">
      <main className={styles.cartao}>
        <h2 className={styles.titulo}>Página não encontrada</h2>
        <p className={styles.subtitulo}>
          O endereço pode ter mudado. <Link to="/">Voltar para a busca</Link>.
        </p>
      </main>
    </Pagina>
  );
}
