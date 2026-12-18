import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Queryable } from '../../db/queryable.js';
import { usuarioDaSessao, type UsuarioAutenticado } from './sessoes.js';

export const COOKIE_SESSAO = 'radar_sessao';

// Ensina ao TypeScript que, nas rotas protegidas, request.usuario existe.
declare module 'fastify' {
  interface FastifyRequest {
    usuario?: UsuarioAutenticado;
  }
}

/**
 * Gancho (preHandler) para rotas que exigem login: lê o cookie, encontra o usuário
 * e o coloca em request.usuario. Sem sessão válida, responde 401 e a rota nem roda.
 */
export function exigirLogin(db: Queryable) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const token = req.cookies[COOKIE_SESSAO];
    const usuario = token ? await usuarioDaSessao(db, token) : null;
    if (!usuario) {
      return reply
        .code(401)
        .send({ erro: 'nao_autenticado', mensagem: 'Faça login para continuar.' });
    }
    req.usuario = usuario;
  };
}

/** Para as rotas que rodam depois do exigirLogin: o usuário com certeza existe. */
export function usuarioLogado(req: FastifyRequest): UsuarioAutenticado {
  if (!req.usuario) throw new Error('rota protegida sem exigirLogin');
  return req.usuario;
}
