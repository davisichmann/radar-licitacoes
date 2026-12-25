import compress from '@fastify/compress';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Queryable } from './db/queryable.js';
import { descadastroRoutes } from './modules/alertas/descadastro-routes.js';
import { authRoutes } from './modules/auth/auth-routes.js';
import { cnaesRoutes } from './modules/cnaes/cnaes-routes.js';
import { editaisRoutes } from './modules/editais/editais-routes.js';
import { novidadesRoutes } from './modules/novidades/novidades-routes.js';
import { perfisRoutes } from './modules/perfis/perfis-routes.js';
import { salvosRoutes } from './modules/salvos/salvos-routes.js';

// Mensagens de validação em português (ex.: "Número muito pequeno: esperado >= 0").
z.config(z.locales.ptBR());

interface AppDeps {
  db: Queryable;
  logger?: boolean;
  /** Cookie só por HTTPS. Ligado em produção. */
  cookieSeguro?: boolean;
  /** Tentativas de login/cadastro por IP a cada 15 min. */
  limiteTentativas?: number;
  /** Prefixo das rotas da API. Em produção "/api": site e API dividem o mesmo endereço. */
  prefixo?: string;
  /** Pasta do front compilado (apps/web/dist). Se informada, a API também serve o site. */
  pastaWeb?: string;
  /**
   * Atrás de um proxy (Railway, Nginx...), o IP que chega na conexão é o do proxy, e o do
   * usuário vem no cabeçalho X-Forwarded-For. Sem isto, o limite de tentativas de login
   * valeria para todos os usuários juntos, como se fossem um IP só.
   */
  atrasDeProxy?: boolean;
  /** Chave para assinar os links de descadastro dos e-mails. */
  segredo?: string;
}

// A app é montada numa função (sem chamar listen) para que os testes consigam
// criá-la e fazer requisições em memória com app.inject().
// Quem cria a conexão com o banco (server.ts ou o teste) é quem fecha.
export function buildApp({
  db,
  logger = false,
  cookieSeguro = false,
  limiteTentativas = 10,
  prefixo = '',
  pastaWeb,
  atrasDeProxy = false,
  segredo = 'segredo-de-desenvolvimento-nao-use-em-producao',
}: AppDeps) {
  const app = Fastify({ logger, trustProxy: atrasDeProxy });

  // Cabeçalhos de segurança: Content-Security-Policy (só carrega script/estilo do próprio
  // site), HSTS (navegador passa a usar sempre HTTPS), X-Content-Type-Options etc.
  app.register(helmet);
  // gzip/brotli conforme o navegador aceita: o JS do site cai de ~340 KB para ~105 KB.
  app.register(compress);
  app.register(cookie);
  // global: false = o limite só vale nas rotas que pedirem (login e cadastro).
  app.register(rateLimit, { global: false });

  // Erros inesperados (bug, banco fora do ar...): o detalhe vai para o log, e o cliente
  // recebe só uma mensagem genérica. Mensagens internas, como erros de SQL, dão pistas
  // sobre o sistema para quem quer atacá-lo.
  app.setErrorHandler((erro: FastifyError, req, reply) => {
    if (erro.statusCode && erro.statusCode < 500) {
      return reply
        .code(erro.statusCode)
        .send({ erro: 'requisicao_invalida', mensagem: erro.message });
    }
    req.log.error({ err: erro }, 'erro inesperado');
    return reply
      .code(500)
      .send({ erro: 'erro_interno', mensagem: 'Erro interno. Tente novamente.' });
  });

  app.register(
    async (api) => {
      api.get('/health', async (_req, reply) => {
        try {
          await db.query('SELECT 1');
          return { status: 'ok', db: 'up' };
        } catch (err) {
          api.log.error(err, 'health check: banco indisponível');
          return reply.code(503).send({ status: 'degraded', db: 'down' });
        }
      });

      api.register(editaisRoutes(db));
      api.register(authRoutes(db, { cookieSeguro, limiteTentativas }));
      api.register(perfisRoutes(db));
      api.register(novidadesRoutes(db));
      api.register(salvosRoutes(db));
      api.register(cnaesRoutes(db));
      api.register(descadastroRoutes(db, segredo));
    },
    { prefix: prefixo },
  );

  if (pastaWeb) servirSite(app, pastaWeb, prefixo);

  return app;
}

/**
 * Serve o front compilado. Arquivos de /assets têm um hash no nome (index-3f2a1c.js):
 * se o conteúdo muda, o nome muda, então o navegador pode guardá-los "para sempre".
 * O index.html, ao contrário, nunca vai para o cache: é ele que aponta para os assets novos.
 */
function servirSite(app: FastifyInstance, pastaWeb: string, prefixo: string) {
  app.register(fastifyStatic, {
    root: pastaWeb,
    wildcard: false, // só arquivos que existem; o resto cai no notFoundHandler abaixo
    setHeaders: (reply, caminho) => {
      reply.header(
        'cache-control',
        /[\\/]assets[\\/]/.test(caminho) ? 'public, max-age=31536000, immutable' : 'no-cache',
      );
    },
  });

  // SPA: /perfis/7 não é um arquivo, é uma rota do React Router. Qualquer GET que não
  // seja da API recebe o index.html, e o React decide o que mostrar.
  app.setNotFoundHandler((req, reply) => {
    const ehApi = prefixo && req.url.startsWith(`${prefixo}/`);
    if (req.method === 'GET' && !ehApi && req.headers.accept?.includes('text/html')) {
      return reply.header('cache-control', 'no-cache').sendFile('index.html');
    }
    return reply.code(404).send({ erro: 'nao_encontrado', mensagem: 'Rota não encontrada.' });
  });
}
