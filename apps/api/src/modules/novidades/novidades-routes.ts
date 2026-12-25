import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { Queryable } from '../../db/queryable.js';
import { erroDeValidacao } from '../../lib/validacao.js';
import { exigirLogin, usuarioLogado } from '../auth/exigir-login.js';
import { listarNovidades, marcarVistas, resumoNovidades } from './novidades-repository.js';

const id = z.coerce.number().int().positive();

const listaSchema = z.object({
  perfil: id.optional(),
  pagina: z.coerce.number().int().min(1).max(1000).default(1),
  porPagina: z.coerce.number().int().min(1).max(50).default(20),
});

// Corpo opcional: sem nada, marca todas as novidades do usuário.
const vistasSchema = z
  .object({ editalId: id.optional(), perfilId: id.optional() })
  .strict()
  .default({});

export function novidadesRoutes(db: Queryable): FastifyPluginAsync {
  return async (app) => {
    app.addHook('preHandler', exigirLogin(db));

    // Leve de propósito: o menu consulta isto para mostrar o número de não vistas.
    app.get('/novidades/resumo', async (req) => resumoNovidades(db, usuarioLogado(req).id));

    app.get('/novidades', async (req, reply) => {
      const filtros = listaSchema.safeParse(req.query);
      if (!filtros.success) return reply.code(400).send(erroDeValidacao(filtros.error));
      const { perfil, ...pagina } = filtros.data;
      return listarNovidades(db, usuarioLogado(req).id, { perfilId: perfil, ...pagina });
    });

    app.post('/novidades/vistas', async (req, reply) => {
      const alvo = vistasSchema.safeParse(req.body ?? undefined);
      if (!alvo.success) return reply.code(400).send(erroDeValidacao(alvo.error));
      const marcadas = await marcarVistas(db, usuarioLogado(req).id, alvo.data);
      return { marcadas };
    });
  };
}
