import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { Queryable } from '../../db/queryable.js';
import { buscarEditais, buscarEditalPorId } from './busca/busca-repository.js';
import { buscaSchema, idSchema } from './busca/busca-schema.js';

// As rotas são "finas": validam a entrada, chamam o repositório e devolvem a resposta.
// A regra de busca fica no repositório, que pode ser testado e reaproveitado
// (os alertas vão usar a mesma busca).
export function editaisRoutes(db: Queryable): FastifyPluginAsync {
  return async (app) => {
    app.get('/editais', async (req, reply) => {
      const filtros = buscaSchema.safeParse(req.query);
      if (!filtros.success) return reply.code(400).send(erroDeValidacao(filtros.error));
      return buscarEditais(db, filtros.data);
    });

    app.get('/editais/:id', async (req, reply) => {
      const params = idSchema.safeParse(req.params);
      if (!params.success) return reply.code(400).send(erroDeValidacao(params.error));

      const edital = await buscarEditalPorId(db, params.data.id);
      if (!edital)
        return reply.code(404).send({ erro: 'nao_encontrado', mensagem: 'Edital não encontrado' });
      return edital;
    });
  };
}

function erroDeValidacao(erro: z.ZodError) {
  return {
    erro: 'parametros_invalidos',
    detalhes: erro.issues.map((i) => ({ campo: i.path.join('.'), mensagem: i.message })),
  };
}
