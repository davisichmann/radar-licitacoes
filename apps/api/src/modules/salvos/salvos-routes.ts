import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { Queryable } from '../../db/queryable.js';
import { erroDeValidacao } from '../../lib/validacao.js';
import { exigirLogin, usuarioLogado } from '../auth/exigir-login.js';
import {
  listarSalvos,
  MAX_SALVOS,
  removerEncerrados,
  removerSalvo,
  salvarEdital,
} from './salvos-repository.js';

const idSchema = z.object({ editalId: z.coerce.number().int().positive() });

/**
 * PUT e DELETE no próprio recurso (/salvos/:editalId), e não POST "/salvar":
 * os dois são idempotentes por definição do HTTP. Repetir a requisição (clique duplo,
 * rede que reenvia) deixa tudo no mesmo estado, então o front pode tentar de novo sem medo.
 */
export function salvosRoutes(db: Queryable): FastifyPluginAsync {
  return async (app) => {
    app.addHook('preHandler', exigirLogin(db));

    app.get('/salvos', async (req) => ({ itens: await listarSalvos(db, usuarioLogado(req).id) }));

    // Não conflita com /salvos/:editalId: o roteador do Fastify prefere o caminho fixo.
    app.delete('/salvos/encerrados', async (req) => ({
      removidos: await removerEncerrados(db, usuarioLogado(req).id),
    }));

    app.put('/salvos/:editalId', async (req, reply) => {
      const params = idSchema.safeParse(req.params);
      if (!params.success) return reply.code(400).send(erroDeValidacao(params.error));
      const resultado = await salvarEdital(db, usuarioLogado(req).id, params.data.editalId);
      if (resultado === 'edital_inexistente')
        return reply.code(404).send({ erro: 'nao_encontrado', mensagem: 'Edital não encontrado' });
      if (resultado === 'limite')
        return reply.code(422).send({
          erro: 'limite_de_salvos',
          mensagem: `Você já acompanha ${MAX_SALVOS} editais. Remova os encerrados para abrir espaço.`,
        });
      return reply.code(204).send();
    });

    app.delete('/salvos/:editalId', async (req, reply) => {
      const params = idSchema.safeParse(req.params);
      if (!params.success) return reply.code(400).send(erroDeValidacao(params.error));
      await removerSalvo(db, usuarioLogado(req).id, params.data.editalId);
      return reply.code(204).send();
    });
  };
}
