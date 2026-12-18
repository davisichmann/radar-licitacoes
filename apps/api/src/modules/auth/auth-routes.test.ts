import { describe, expect, it } from 'vitest';
import { usarAppDeTeste } from '../../test/app-de-teste.js';

const { app, client, cadastrar } = usarAppDeTeste();

const post = (url: string, payload: object, cookie?: string) =>
  app.inject({ method: 'POST', url, payload, headers: cookie ? { cookie } : {} });

describe('cadastro', () => {
  it('cria a conta, já deixa logado e guarda só o hash da senha', async () => {
    const res = await post('/auth/cadastro', {
      nome: 'Ana',
      email: ' Ana@Exemplo.com ',
      senha: 'senha-segura-123',
    });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ nome: 'Ana', email: 'ana@exemplo.com' });
    const cookie = res.cookies.find((c) => c.name === 'radar_sessao');
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' });

    const { rows } = await client.query('SELECT senha_hash FROM usuarios WHERE email = $1', [
      'ana@exemplo.com',
    ]);
    expect(rows[0].senha_hash).toMatch(/^scrypt\$/);
    expect(rows[0].senha_hash).not.toContain('senha-segura-123');
  });

  it('não aceita e-mail repetido, nem com maiúsculas diferentes', async () => {
    await cadastrar('ana@exemplo.com');
    const res = await post('/auth/cadastro', {
      nome: 'Outra',
      email: 'ANA@exemplo.com',
      senha: 'outra-senha-123',
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().erro).toBe('email_em_uso');
  });

  it('valida e-mail e tamanho mínimo da senha', async () => {
    const res = await post('/auth/cadastro', { nome: 'Ana', email: 'nao-e-email', senha: '123' });
    expect(res.statusCode).toBe(400);
    expect(
      res
        .json()
        .detalhes.map((d: { campo: string }) => d.campo)
        .sort(),
    ).toEqual(['email', 'senha']);
  });
});

describe('login, sessão e logout', () => {
  it('faz login e acessa /auth/eu com o cookie', async () => {
    await cadastrar('ana@exemplo.com', 'senha-segura-123');

    const login = await post('/auth/login', {
      email: 'ana@exemplo.com',
      senha: 'senha-segura-123',
    });
    expect(login.statusCode).toBe(200);
    const token = login.cookies.find((c) => c.name === 'radar_sessao')!.value;

    const eu = await app.inject({
      method: 'GET',
      url: '/auth/eu',
      headers: { cookie: `radar_sessao=${token}` },
    });
    expect(eu.statusCode).toBe(200);
    expect(eu.json()).toMatchObject({ email: 'ana@exemplo.com' });
  });

  it('responde igual para senha errada e e-mail inexistente', async () => {
    await cadastrar('ana@exemplo.com', 'senha-segura-123');

    const senhaErrada = await post('/auth/login', {
      email: 'ana@exemplo.com',
      senha: 'errada-errada',
    });
    const semConta = await post('/auth/login', {
      email: 'ninguem@exemplo.com',
      senha: 'errada-errada',
    });

    expect(senhaErrada.statusCode).toBe(401);
    expect(semConta.statusCode).toBe(401);
    expect(senhaErrada.json()).toEqual(semConta.json());
  });

  it('guarda o hash do token, e não o token, no banco', async () => {
    const { cookie } = await cadastrar();
    const token = cookie.split('=')[1]!;
    const { rows } = await client.query('SELECT encode(token_hash, $1) AS h FROM sessoes', [
      'base64',
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].h).not.toContain(token);
  });

  it('logout encerra a sessão no servidor', async () => {
    const { cookie } = await cadastrar();

    const sair = await post('/auth/logout', {}, cookie);
    expect(sair.statusCode).toBe(204);

    // Mesmo que alguém tenha guardado o cookie, ele não vale mais.
    const eu = await app.inject({ method: 'GET', url: '/auth/eu', headers: { cookie } });
    expect(eu.statusCode).toBe(401);
  });

  it('recusa sessão expirada ou token inventado', async () => {
    const { cookie } = await cadastrar();
    await client.query(`UPDATE sessoes SET expira_em = now() - interval '1 minute'`);

    expect(
      (await app.inject({ method: 'GET', url: '/auth/eu', headers: { cookie } })).statusCode,
    ).toBe(401);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/auth/eu',
          headers: { cookie: 'radar_sessao=inventado' },
        })
      ).statusCode,
    ).toBe(401);
  });
});
