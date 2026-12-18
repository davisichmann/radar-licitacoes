import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { CampoTexto } from '../components/CampoTexto';
import { Pagina } from '../components/Pagina';
import { useEntrar, useSessao } from '../hooks/useSessao';
import styles from './Formulario.module.css';

/** Só aceita voltar para caminhos do próprio site (evita redirecionar para outro domínio). */
export function destinoSeguro(voltar: string | null) {
  return voltar && voltar.startsWith('/') && !voltar.startsWith('//') ? voltar : '/perfis';
}

export function Entrar() {
  const [params] = useSearchParams();
  const destino = destinoSeguro(params.get('voltar'));
  const sessao = useSessao();
  const entrar = useEntrar();
  const navegar = useNavigate();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');

  if (sessao.data) return <Navigate to={destino} replace />;

  function enviar(e: FormEvent) {
    e.preventDefault();
    entrar.mutate({ email, senha }, { onSuccess: () => navegar(destino, { replace: true }) });
  }

  return (
    <Pagina secao="conta">
      <main className={styles.cartao}>
        <h2 className={styles.titulo}>
          Entrar <em>no Radar</em>
        </h2>
        <p className={styles.subtitulo}>
          Acompanhe seus perfis e receba os editais que importam para sua empresa.
        </p>

        <form className={styles.form} onSubmit={enviar} noValidate>
          {entrar.isError && (
            <p className={styles.erroGeral} role="alert">
              {entrar.error.message}
            </p>
          )}
          <CampoTexto
            rotulo="E-mail"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <CampoTexto
            rotulo="Senha"
            type="password"
            autoComplete="current-password"
            required
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
          <div className={styles.acoes}>
            <button type="submit" className={styles.primario} disabled={entrar.isPending}>
              {entrar.isPending ? 'Entrando…' : 'Entrar'}
            </button>
            <span className={styles.link}>
              Novo por aqui?{' '}
              <Link to={`/criar-conta?voltar=${encodeURIComponent(destino)}`}>Criar conta</Link>
            </span>
          </div>
        </form>
      </main>
    </Pagina>
  );
}
