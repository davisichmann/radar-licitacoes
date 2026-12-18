import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { Queryable } from '../../db/queryable.js';
import { usuarioDoToken } from './descadastro.js';

/**
 * POST /alertas/descadastrar?t=<token>: desliga o alerta por e-mail de todos os perfis do usuário.
 *
 * É POST (e não GET) de propósito: antivírus e leitores de e-mail costumam "visitar" os links
 * de um e-mail para checar se são seguros. Se fosse GET, essa visita já descadastraria a pessoa.
 * O Gmail chama este endereço com POST quando a pessoa clica em "Cancelar inscrição"
 * (cabeçalhos List-Unsubscribe e List-Unsubscribe-Post, RFC 8058).
 */
export function descadastroRoutes(db: Queryable, segredo: string): FastifyPluginAsync {
  return async (app) => {
    // O Gmail manda o corpo "List-Unsubscribe=One-Click" como formulário. Não precisamos
    // dele (o token está na URL), mas sem um parser o Fastify recusaria com 415.
    app.addContentTypeParser(
      'application/x-www-form-urlencoded',
      { parseAs: 'string' },
      (_req, _corpo, feito) => feito(null, {}),
    );

    app.post('/alertas/descadastrar', async (req, reply) => {
      const consulta = z.object({ t: z.string().max(200) }).safeParse(req.query);
      const usuarioId = consulta.success ? usuarioDoToken(segredo, consulta.data.t) : null;
      if (!usuarioId) {
        return reply
          .code(400)
          .send({ erro: 'token_invalido', mensagem: 'Link de descadastro inválido.' });
      }
      const res = await db.query(
        'UPDATE perfis SET alerta_email = false, atualizado_em = now() WHERE usuario_id = $1 AND alerta_email',
        [usuarioId],
      );
      return { descadastrado: true, perfisAfetados: res.rowCount ?? 0 };
    });
  };
}
