import { describe, expect, it } from 'vitest';
import { gerarToken, verificarToken } from '../../lib/assinatura.js';
import { usarAppDeTeste } from '../../test/app-de-teste.js';
import { tokenDeDescadastro } from './descadastro.js';

const { app, client, cadastrar } = usarAppDeTeste();
// O app de teste usa o segredo padrão de desenvolvimento.
const SEGREDO = 'segredo-de-desenvolvimento-nao-use-em-producao';

async function criarPerfis(cookie: string, quantos: number) {
  for (let i = 0; i < quantos; i++) {
    await app.inject({
      method: 'POST',
      url: '/perfis',
      headers: { cookie },
      payload: { nome: `Perfil ${i}`, palavrasChave: ['limpeza'] },
    });
  }
}

const alertasLigados = async (usuarioId: number) =>
  Number(
    (
      await client.query('SELECT count(*) FROM perfis WHERE usuario_id = $1 AND alerta_email', [
        usuarioId,
      ])
    ).rows[0].count,
  );

describe('POST /alertas/descadastrar', () => {
  it('desliga o e-mail de todos os perfis do dono do token, e só dele', async () => {
    const ana = await cadastrar('ana@exemplo.com');
    const bia = await cadastrar('bia@exemplo.com');
    await criarPerfis(ana.cookie, 2);
    await criarPerfis(bia.cookie, 1);
    const t = encodeURIComponent(tokenDeDescadastro(SEGREDO, ana.usuario.id));

    const res = await app.inject({ method: 'POST', url: `/alertas/descadastrar?t=${t}` });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ descadastrado: true, perfisAfetados: 2 });
    expect(await alertasLigados(ana.usuario.id)).toBe(0);
    expect(await alertasLigados(bia.usuario.id)).toBe(1);
  });

  it('aceita o POST "um clique" do Gmail, que vem como formulário', async () => {
    const ana = await cadastrar();
    await criarPerfis(ana.cookie, 1);
    const t = encodeURIComponent(tokenDeDescadastro(SEGREDO, ana.usuario.id));

    const res = await app.inject({
      method: 'POST',
      url: `/alertas/descadastrar?t=${t}`,
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: 'List-Unsubscribe=One-Click',
    });

    expect(res.statusCode).toBe(200);
    expect(await alertasLigados(ana.usuario.id)).toBe(0);
  });

  it('recusa token inválido, adulterado ou de outro propósito', async () => {
    const ana = await cadastrar();
    const valido = tokenDeDescadastro(SEGREDO, ana.usuario.id);
    const outroUsuario = valido.replace(/^\d+/, String(ana.usuario.id + 1));
    const outroProposito = gerarToken(SEGREDO, 'redefinir-senha', ana.usuario.id);

    for (const t of ['', 'abc', outroUsuario, outroProposito]) {
      const res = await app.inject({
        method: 'POST',
        url: `/alertas/descadastrar?t=${encodeURIComponent(t)}`,
      });
      expect(res.statusCode).toBe(400);
    }
    expect((await app.inject({ method: 'POST', url: '/alertas/descadastrar' })).statusCode).toBe(
      400,
    );
  });
});

describe('tokens assinados', () => {
  it('só o mesmo segredo valida o token', () => {
    const token = gerarToken('segredo-a'.repeat(4), 'x', 42);
    expect(verificarToken('segredo-a'.repeat(4), 'x', token)).toBe(42);
    expect(verificarToken('segredo-b'.repeat(4), 'x', token)).toBeNull();
  });
});
