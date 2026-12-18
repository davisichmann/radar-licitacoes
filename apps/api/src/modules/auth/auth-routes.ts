import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { Queryable } from '../../db/queryable.js';
import { gerarHashDeSenha, HASH_FICTICIO, verificarSenha } from '../../lib/senhas.js';
import { erroDeValidacao } from '../../lib/validacao.js';
import { COOKIE_SESSAO, exigirLogin, usuarioLogado } from './exigir-login.js';
import { criarSessao, DURACAO_SESSAO_DIAS, encerrarSessao } from './sessoes.js';

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'E-mail inválido' }))
  .pipe(z.string().max(200));

const cadastroSchema = z.object({
  nome: z.string().trim().min(2).max(120),
  email,
  // Comprimento importa mais que símbolos obrigatórios. O teto evita que alguém
  // mande 1 MB de "senha" para o scrypt processar.
  senha: z.string().min(8, { error: 'A senha precisa ter pelo menos 8 caracteres' }).max(200),
});

const loginSchema = z.object({ email, senha: z.string().min(1).max(200) });

export interface AuthOpcoes {
  cookieSeguro: boolean;
  /** Tentativas de login/cadastro por IP a cada 15 minutos. */
  limiteTentativas: number;
}

export function authRoutes(db: Queryable, opcoes: AuthOpcoes): FastifyPluginAsync {
  const limite = { rateLimit: { max: opcoes.limiteTentativas, timeWindow: '15 minutes' } };

  function gravarCookie(reply: FastifyReply, token: string) {
    reply.setCookie(COOKIE_SESSAO, token, {
      httpOnly: true, // o JavaScript da página não consegue ler: protege contra XSS
      sameSite: 'lax', // não vai em requisições POST vindas de outros sites: protege contra CSRF
      secure: opcoes.cookieSeguro, // só por HTTPS (em produção)
      path: '/',
      maxAge: DURACAO_SESSAO_DIAS * 24 * 60 * 60,
    });
  }

  return async (app) => {
    app.post('/auth/cadastro', { config: limite }, async (req, reply) => {
      const dados = cadastroSchema.safeParse(req.body);
      if (!dados.success) return reply.code(400).send(erroDeValidacao(dados.error));
      const { nome, email, senha } = dados.data;

      const senhaHash = await gerarHashDeSenha(senha);
      // ON CONFLICT DO NOTHING + RETURNING: se o e-mail já existe, não volta linha.
      // Evita a corrida de "verificar se existe" e "inserir" em dois passos.
      const { rows } = await db.query<{ id: string }>(
        `INSERT INTO usuarios (nome, email, senha_hash) VALUES ($1, $2, $3)
         ON CONFLICT (lower(email)) DO NOTHING RETURNING id`,
        [nome, email, senhaHash],
      );
      if (!rows[0]) {
        return reply
          .code(409)
          .send({ erro: 'email_em_uso', mensagem: 'Já existe uma conta com este e-mail.' });
      }

      const id = Number(rows[0].id);
      gravarCookie(reply, await criarSessao(db, id, req.headers['user-agent']));
      return reply.code(201).send({ id, nome, email });
    });

    app.post('/auth/login', { config: limite }, async (req, reply) => {
      const dados = loginSchema.safeParse(req.body);
      if (!dados.success) return reply.code(400).send(erroDeValidacao(dados.error));

      const { rows } = await db.query<{
        id: string;
        nome: string;
        email: string;
        senha_hash: string;
      }>('SELECT id, nome, email, senha_hash FROM usuarios WHERE lower(email) = $1', [
        dados.data.email,
      ]);
      const usuario = rows[0];
      // Mesmo sem usuário, verificamos uma senha fictícia: a resposta demora o mesmo
      // tempo nos dois casos, e o tempo não revela quais e-mails têm conta.
      const senhaOk = await verificarSenha(
        dados.data.senha,
        usuario?.senha_hash ?? (await HASH_FICTICIO),
      );
      if (!usuario || !senhaOk) {
        // Mensagem única: não dizemos se o erro foi o e-mail ou a senha.
        return reply
          .code(401)
          .send({ erro: 'credenciais_invalidas', mensagem: 'E-mail ou senha incorretos.' });
      }

      const id = Number(usuario.id);
      gravarCookie(reply, await criarSessao(db, id, req.headers['user-agent']));
      return { id, nome: usuario.nome, email: usuario.email };
    });

    app.post('/auth/logout', async (req, reply) => {
      const token = req.cookies[COOKIE_SESSAO];
      if (token) await encerrarSessao(db, token);
      reply.clearCookie(COOKIE_SESSAO, { path: '/' });
      return reply.code(204).send();
    });

    app.get('/auth/eu', { preHandler: exigirLogin(db) }, async (req) => usuarioLogado(req));
  };
}
