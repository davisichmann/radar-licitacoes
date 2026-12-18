import { useMutation } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { descadastrar } from '../api/conta';
import { Pagina } from '../components/Pagina';
import styles from './Formulario.module.css';

/**
 * Página do link "Não quero mais receber" do e-mail. Pede um clique de confirmação em vez de
 * descadastrar ao abrir: antivírus e leitores de e-mail costumam abrir os links sozinhos.
 */
export function Descadastrar() {
  const [params] = useSearchParams();
  const token = params.get('t') ?? '';
  const acao = useMutation({ mutationFn: () => descadastrar(token) });

  return (
    <Pagina secao="conta">
      <main className={styles.cartao}>
        {acao.isSuccess ? (
          <>
            <h2 className={styles.titulo}>
              Pronto, <em>sem mais e-mails</em>
            </h2>
            <p className={styles.subtitulo}>
              Desligamos o alerta por e-mail dos seus perfis. Eles continuam salvos: para voltar a
              receber, marque &ldquo;Por e-mail&rdquo; em <Link to="/perfis">Meus perfis</Link>.
            </p>
          </>
        ) : (
          <>
            <h2 className={styles.titulo}>
              Parar os <em>alertas por e-mail?</em>
            </h2>
            <p className={styles.subtitulo}>
              Você deixa de receber o resumo diário de editais. Seus perfis continuam salvos e você
              pode religar quando quiser.
            </p>
            {(acao.isError || !token) && (
              <p className={styles.erroGeral} role="alert">
                {token ? acao.error?.message : 'Link de descadastro inválido.'} Se preferir,
                desligue os alertas em <Link to="/perfis">Meus perfis</Link>.
              </p>
            )}
            <div className={styles.acoes}>
              <button
                type="button"
                className={styles.primario}
                disabled={!token || acao.isPending}
                onClick={() => acao.mutate()}
              >
                {acao.isPending ? 'Descadastrando…' : 'Parar os alertas'}
              </button>
              <Link to="/" className={styles.link}>
                Cancelar
              </Link>
            </div>
          </>
        )}
      </main>
    </Pagina>
  );
}
