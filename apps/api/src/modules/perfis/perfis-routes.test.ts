import { beforeEach, describe, expect, it } from 'vitest';
import { usarAppDeTeste } from '../../test/app-de-teste.js';

const { app, client, cadastrar } = usarAppDeTeste();

beforeEach(async () => {
  await client.query(
    `INSERT INTO cnaes (codigo, descricao, atividades, sugestoes) VALUES
       ('4751201', 'COMÉRCIO VAREJISTA DE INFORMÁTICA', '{"IMPRESSORAS; COMÉRCIO VAREJISTA"}', '{impressoras}'),
       ('8121400', 'LIMPEZA EM PRÉDIOS E EM DOMICÍLIOS', '{"FAXINA; SERVIÇOS DE"}', '{faxina}')
     ON CONFLICT DO NOTHING`,
  );
});

const perfilValido = {
  nome: 'Informática no Sul',
  palavrasChave: ['notebooks', 'impressoras', 'Notebooks'],
  cnaes: ['4751-2/01'],
  ufs: ['PR', 'SC'],
  modalidades: [6, 8],
  valorMinimo: 10000,
  valorMaximo: 500000,
};

const req = (
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  url: string,
  cookie?: string,
  payload?: object,
) => app.inject({ method, url, payload, headers: cookie ? { cookie } : {} });

describe('perfis', () => {
  it('exige login', async () => {
    expect((await req('GET', '/perfis')).statusCode).toBe(401);
    expect((await req('POST', '/perfis', undefined, perfilValido)).statusCode).toBe(401);
  });

  it('cria, lista, atualiza e exclui um perfil', async () => {
    const { cookie } = await cadastrar();

    const criado = await req('POST', '/perfis', cookie, perfilValido);
    expect(criado.statusCode).toBe(201);
    const perfil = criado.json();
    expect(perfil).toMatchObject({
      nome: 'Informática no Sul',
      palavrasChave: ['notebooks', 'impressoras'], // repetida removida
      cnaes: [{ codigo: '4751201', codigoFormatado: '4751-2/01', sugestoes: ['impressoras'] }],
      ufs: ['PR', 'SC'],
      alertaEmail: true,
      ativo: true,
    });

    expect((await req('GET', '/perfis', cookie)).json().itens).toHaveLength(1);

    const atualizado = await req('PUT', `/perfis/${perfil.id}`, cookie, {
      ...perfilValido,
      nome: 'Só PR',
      ufs: ['PR'],
    });
    expect(atualizado.json()).toMatchObject({ nome: 'Só PR', ufs: ['PR'] });

    expect((await req('DELETE', `/perfis/${perfil.id}`, cookie)).statusCode).toBe(204);
    expect((await req('GET', '/perfis', cookie)).json().itens).toEqual([]);
  });

  it('um usuário não vê, não altera e não exclui o perfil de outro (404)', async () => {
    const ana = await cadastrar('ana@exemplo.com');
    const bruno = await cadastrar('bruno@exemplo.com');
    const perfilDaAna = (await req('POST', '/perfis', ana.cookie, perfilValido)).json();

    expect((await req('GET', '/perfis', bruno.cookie)).json().itens).toEqual([]);
    expect(
      (await req('PUT', `/perfis/${perfilDaAna.id}`, bruno.cookie, perfilValido)).statusCode,
    ).toBe(404);
    expect((await req('DELETE', `/perfis/${perfilDaAna.id}`, bruno.cookie)).statusCode).toBe(404);
    expect((await req('GET', '/perfis', ana.cookie)).json().itens).toHaveLength(1);
  });

  it.each([
    [{ ...perfilValido, palavrasChave: [], cnaes: [] }, 'palavrasChave'],
    [{ ...perfilValido, valorMinimo: 900, valorMaximo: 100 }, 'valorMinimo'],
    [{ ...perfilValido, ufs: ['XX'] }, 'ufs.0'],
    [{ ...perfilValido, modalidades: [9] }, 'modalidades.0'],
    [{ ...perfilValido, cnaes: ['9999999'] }, 'cnaes'],
  ])('recusa perfil inválido (%#)', async (payload, campo) => {
    const { cookie } = await cadastrar();
    const res = await req('POST', '/perfis', cookie, payload);
    expect(res.statusCode).toBe(400);
    expect(res.json().detalhes.map((d: { campo: string }) => d.campo)).toContain(campo);
  });

  it('limita a 10 perfis por conta', async () => {
    const { cookie } = await cadastrar();
    for (let i = 0; i < 10; i++)
      await req('POST', '/perfis', cookie, { ...perfilValido, nome: `P${i}` });
    const res = await req('POST', '/perfis', cookie, perfilValido);
    expect(res.statusCode).toBe(422);
  });
});

describe('GET /cnaes', () => {
  it('busca por texto sem acento e por código', async () => {
    const porTexto = (await req('GET', '/cnaes?q=informatica')).json().itens;
    expect(porTexto.map((c: { codigo: string }) => c.codigo)).toEqual(['4751201']);

    const porCodigo = (await req('GET', '/cnaes?q=8121-4')).json().itens;
    expect(porCodigo[0]).toMatchObject({ codigo: '8121400', sugestoes: ['faxina'] });
  });
});

describe('POST /perfis/previa', () => {
  it('mostra os editais abertos que casam com o perfil, sem salvar nada', async () => {
    const { criarEdital } = await import('../../test/fabrica-editais.js');
    await criarEdital(client, { objeto: 'Aquisição de notebooks', uf: 'PR' });
    await criarEdital(client, { objeto: 'Aquisição de impressoras multifuncionais', uf: 'SC' });
    await criarEdital(client, { objeto: 'Aquisição de pneus', uf: 'PR' });
    const { cookie } = await cadastrar();

    const res = await req('POST', '/perfis/previa', cookie, {
      palavrasChave: ['notebooks', 'impressoras'],
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().total).toBe(2);
    expect((await req('GET', '/perfis', cookie)).json().itens).toEqual([]);
  });

  it('sem palavras-chave, usa as sugestões dos CNAEs escolhidos', async () => {
    const { criarEdital } = await import('../../test/fabrica-editais.js');
    await criarEdital(client, { objeto: 'Contratação de faxina em prédios públicos' });
    const { cookie } = await cadastrar();

    const res = await req('POST', '/perfis/previa', cookie, { cnaes: ['8121400'] });

    expect(res.json().itens.map((e: { objeto: string }) => e.objeto)).toEqual([
      'Contratação de faxina em prédios públicos',
    ]);
  });

  it('com um CNAE sem sugestões e sem palavras-chave, não encontra nada (em vez de tudo)', async () => {
    const { criarEdital } = await import('../../test/fabrica-editais.js');
    await criarEdital(client, { objeto: 'Aquisição de pneus' });
    await client.query(
      `INSERT INTO cnaes (codigo, descricao, atividades, sugestoes)
       VALUES ('9999999', 'SEM SUGESTÕES', '{}', '{}')`,
    );
    const { cookie } = await cadastrar();

    const res = await req('POST', '/perfis/previa', cookie, { cnaes: ['9999999'] });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ total: 0, itens: [] });
  });

  it('exige login e valida o perfil', async () => {
    expect(
      (await req('POST', '/perfis/previa', undefined, { palavrasChave: ['x1'] })).statusCode,
    ).toBe(401);
    const { cookie } = await cadastrar();
    expect((await req('POST', '/perfis/previa', cookie, {})).statusCode).toBe(400);
  });
});
