import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { Queryable } from '../../db/queryable.js';
import { erroDeValidacao } from '../../lib/validacao.js';
import { buscarCnaes } from './cnaes-repository.js';

const buscaSchema = z.object({ q: z.string().trim().min(2).max(100) });

export function cnaesRoutes(db: Queryable): FastifyPluginAsync {
  return async (app) => {
    // Pública: a lista do CNAE é informação pública do IBGE.
    app.get('/cnaes', async (req, reply) => {
      const params = buscaSchema.safeParse(req.query);
      if (!params.success) return reply.code(400).send(erroDeValidacao(params.error));
      return { itens: await buscarCnaes(db, params.data.q) };
    });
  };
}
