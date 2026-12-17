import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { ErroApi } from '../api/cliente';
import { CampoTexto } from '../components/CampoTexto';
import { Pagina } from '../components/Pagina';
import { useCriarConta, useSessao } from '../hooks/useSessao';
import { destinoSeguro } from './Entrar';
import styles from './Formulario.module.css';

export function CriarConta() {
  const [params] = useSearchParams();
  const destino = destinoSeguro(params.get('voltar'));
  const sessao = useSessao();
  const criar = useCriarConta();
  const navegar = useNavigate();
  const [dados, setDados] = useState({ nome: '', email: '', senha: '' });

  if (sessao.data) return <Navigate to={destino} replace />;

  const campos = criar.error instanceof ErroApi ? criar.error.campos : {};
  const erroGeral = criar.isError && !Object.keys(campos).length ? criar.error.message : null;
  const mudar = (campo: keyof typeof dados) => (e: { target: { value: string } }) =>
    setDados((d) => ({ ...d, [campo]: e.target.value }));

  function enviar(e: FormEvent) {
    e.preventDefault();
    criar.mutate(dados, { onSuccess: () => navegar(destino, { replace: true }) });
  }

  return (
    <Pagina secao="conta">
      <main className={styles.cartao}>
        <h2 className={styles.titulo}>
          Criar <em>conta</em>
        </h2>
        <p className={styles.subtitulo}>
          Grátis. Depois você cadastra o que sua empresa vende e o Radar faz o resto.
        </p>

        <form className={styles.form} onSubmit={enviar} noValidate>
          {erroGeral && (
            <p className={styles.erroGeral} role="alert">
              {erroGeral}
            </p>
          )}
          <CampoTexto
            rotulo="Seu nome"
            autoComplete="name"
            value={dados.nome}
            onChange={mudar('nome')}
            erro={campos.nome}
          />
          <CampoTexto
            rotulo="E-mail"
            type="email"
            autoComplete="email"
            value={dados.email}
            onChange={mudar('email')}
            erro={campos.email}
          />
          <CampoTexto
            rotulo="Senha"
            type="password"
            autoComplete="new-password"
            value={dados.senha}
            onChange={mudar('senha')}
            dica="Pelo menos 8 caracteres. Uma frase curta é mais segura e fácil de lembrar."
            erro={campos.senha}
          />
          <div className={styles.acoes}>
            <button type="submit" className={styles.primario} disabled={criar.isPending}>
              {criar.isPending ? 'Criando…' : 'Criar conta'}
            </button>
            <span className={styles.link}>
              Já tem conta? <Link to={`/entrar?voltar=${encodeURIComponent(destino)}`}>Entrar</Link>
            </span>
          </div>
        </form>
      </main>
    </Pagina>
  );
}
