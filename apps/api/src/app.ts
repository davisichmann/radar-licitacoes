import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyError } from 'fastify';
import { z } from 'zod';
import type { Queryable } from './db/queryable.js';
import { authRoutes } from './modules/auth/auth-routes.js';
import { cnaesRoutes } from './modules/cnaes/cnaes-routes.js';
import { editaisRoutes } from './modules/editais/editais-routes.js';
import { perfisRoutes } from './modules/perfis/perfis-routes.js';

// Mensagens de validação em português (ex.: "Número muito pequeno: esperado >= 0").
z.config(z.locales.ptBR());

interface AppDeps {
  db: Queryable;
  logger?: boolean;
  /** Cookie só por HTTPS. Ligado em produção. */
  cookieSeguro?: boolean;
  /** Tentativas de login/cadastro por IP a cada 15 min. */
  limiteTentativas?: number;
}

// A app é montada numa função (sem chamar listen) para que os testes consigam
// criá-la e fazer requisições em memória com app.inject().
// Quem cria a conexão com o banco (server.ts ou o teste) é quem fecha.
export function buildApp({
  db,
  logger = false,
  cookieSeguro = false,
  limiteTentativas = 10,
}: AppDeps) {
  const app = Fastify({ logger });

  app.register(cookie);
  // global: false = o limite só vale nas rotas que pedirem (login e cadastro).
  app.register(rateLimit, { global: false });

  app.get('/health', async (_req, reply) => {
    try {
      await db.query('SELECT 1');
      return { status: 'ok', db: 'up' };
    } catch (err) {
      app.log.error(err, 'health check: banco indisponível');
      return reply.code(503).send({ status: 'degraded', db: 'down' });
    }
  });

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

  app.register(editaisRoutes(db));
  app.register(authRoutes(db, { cookieSeguro, limiteTentativas }));
  app.register(perfisRoutes(db));
  app.register(cnaesRoutes(db));

  return app;
}
