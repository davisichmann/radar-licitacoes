import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { Queryable } from '../../db/queryable.js';
import { erroDeValidacao } from '../../lib/validacao.js';
import { exigirLogin, usuarioLogado } from '../auth/exigir-login.js';
import { cnaesInexistentes, obterCnaes } from '../cnaes/cnaes-repository.js';
import { buscarEditais } from '../editais/busca/busca-repository.js';
import { sincronizarNovidades } from '../novidades/novidades-repository.js';
import { filtrosDoPerfil } from './perfil-busca.js';
import { MAX_PERFIS_POR_USUARIO, perfilSchema } from './perfil-schema.js';
import {
  atualizarPerfil,
  contarPerfis,
  criarPerfil,
  excluirPerfil,
  listarPerfis,
  type Perfil,
} from './perfis-repository.js';

const idSchema = z.object({ id: z.coerce.number().int().positive() });

// Perfil de outro usuário responde 404, e não 403: não confirmamos nem que o id existe.
const naoEncontrado = (reply: FastifyReply) =>
  reply.code(404).send({ erro: 'nao_encontrado', mensagem: 'Perfil não encontrado' });

/**
 * Ao salvar, as novidades do perfil são recalculadas na hora: o usuário vê o resultado
 * já ao voltar da edição, sem esperar a próxima coleta do worker. Perfil pausado fica
 * como está (não recebe nada novo, mas também não perde o que já tinha).
 */
async function atualizarNovidades(db: Queryable, perfil: Perfil) {
  if (!perfil.ativo) return;
  const filtros = filtrosDoPerfil(
    perfil,
    perfil.cnaes.flatMap((c) => c.sugestoes),
  );
  await sincronizarNovidades(db, perfil.id, filtros.q ? filtros : null);
}

export function perfisRoutes(db: Queryable): FastifyPluginAsync {
  return async (app) => {
    // O gancho vale para todas as rotas deste plugin, e só para elas (encapsulamento do Fastify).
    app.addHook('preHandler', exigirLogin(db));

    async function validar(body: unknown, reply: FastifyReply) {
      const dados = perfilSchema.safeParse(body);
      if (!dados.success) {
        reply.code(400).send(erroDeValidacao(dados.error));
        return null;
      }
      const inexistentes = await cnaesInexistentes(db, dados.data.cnaes);
      if (inexistentes.length) {
        reply.code(400).send({
          erro: 'parametros_invalidos',
          detalhes: [{ campo: 'cnaes', mensagem: `CNAE inexistente: ${inexistentes.join(', ')}` }],
        });
        return null;
      }
      return dados.data;
    }

    // Prévia: quais editais abertos casam com o perfil que está sendo editado (ainda não salvo).
    // POST porque o perfil vai no corpo; nada é gravado.
    app.post('/perfis/previa', async (req, reply) => {
      const corpo = typeof req.body === 'object' && req.body ? req.body : {};
      const dados = await validar({ nome: 'prévia', ...corpo }, reply);
      if (!dados) return reply;
      const sugestoes = (await obterCnaes(db, dados.cnaes)).flatMap((c) => c.sugestoes);
      const filtros = filtrosDoPerfil(dados, sugestoes);
      // Sem termo (ex.: só um CNAE sem sugestões), o filtro casaria com TODOS os editais abertos.
      if (!filtros.q)
        return { itens: [], total: 0, pagina: 1, porPagina: filtros.porPagina, totalPaginas: 0 };
      return buscarEditais(db, filtros);
    });

    app.get('/perfis', async (req) => ({ itens: await listarPerfis(db, usuarioLogado(req).id) }));

    app.post('/perfis', async (req, reply) => {
      const usuario = usuarioLogado(req);
      const dados = await validar(req.body, reply);
      if (!dados) return reply;
      if ((await contarPerfis(db, usuario.id)) >= MAX_PERFIS_POR_USUARIO) {
        return reply.code(422).send({
          erro: 'limite_de_perfis',
          mensagem: `Cada conta pode ter até ${MAX_PERFIS_POR_USUARIO} perfis.`,
        });
      }
      const perfil = await criarPerfil(db, usuario.id, dados);
      await atualizarNovidades(db, perfil);
      return reply.code(201).send(perfil);
    });

    app.put('/perfis/:id', async (req, reply) => {
      const params = idSchema.safeParse(req.params);
      if (!params.success) return reply.code(400).send(erroDeValidacao(params.error));
      const dados = await validar(req.body, reply);
      if (!dados) return reply;
      const perfil = await atualizarPerfil(db, usuarioLogado(req).id, params.data.id, dados);
      if (!perfil) return naoEncontrado(reply);
      await atualizarNovidades(db, perfil);
      return perfil;
    });

    app.delete('/perfis/:id', async (req, reply) => {
      const params = idSchema.safeParse(req.params);
      if (!params.success) return reply.code(400).send(erroDeValidacao(params.error));
      const excluiu = await excluirPerfil(db, usuarioLogado(req).id, params.data.id);
      return excluiu ? reply.code(204).send() : naoEncontrado(reply);
    });
  };
}
