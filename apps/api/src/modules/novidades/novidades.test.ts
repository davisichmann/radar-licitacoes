import { describe, expect, it } from 'vitest';
import { usarAppDeTeste } from '../../test/app-de-teste.js';
import { criarEdital, emDias } from '../../test/fabrica-editais.js';
import { casarNovidades } from './novidades-job.js';

const { app, client, cadastrar } = usarAppDeTeste();
const log = { warn: () => {} };

const req = (method: 'GET' | 'POST' | 'PUT', url: string, cookie?: string, payload?: object) =>
  app.inject({ method, url, payload, headers: cookie ? { cookie } : {} });

async function criarPerfil(cookie: string, dados: Record<string, unknown>) {
  const res = await req('POST', '/perfis', cookie, { nome: 'Limpeza', ...dados });
  expect(res.statusCode).toBe(201);
  return res.json() as { id: number };
}

const objetos = async (cookie: string, query = '') =>
  (await req('GET', `/novidades${query}`, cookie))
    .json()
    .itens.map((n: { objeto: string; novo: boolean }) => [n.objeto, n.novo]);

const resumo = async (cookie: string) => (await req('GET', '/novidades/resumo', cookie)).json();

describe('novidades dos perfis', () => {
  it('exige login', async () => {
    expect((await req('GET', '/novidades')).statusCode).toBe(401);
    expect((await req('GET', '/novidades/resumo')).statusCode).toBe(401);
    expect((await req('POST', '/novidades/vistas')).statusCode).toBe(401);
  });

  it('ao criar o perfil, já mostra os editais abertos que casam, todos como novos', async () => {
    await criarEdital(client, { objeto: 'Material de limpeza' });
    await criarEdital(client, { objeto: 'Pneus para frota' });
    await criarEdital(client, {
      objeto: 'Limpeza que já fechou',
      dataEncerramentoProposta: emDias(-1),
    });
    const { cookie } = await cadastrar();

    const perfil = await criarPerfil(cookie, { palavrasChave: ['limpeza'] });

    expect(await objetos(cookie)).toEqual([['Material de limpeza', true]]);
    expect(await resumo(cookie)).toEqual({
      naoVistas: 1,
      perfis: [{ id: perfil.id, nome: 'Limpeza', ativo: true, naoVistas: 1, total: 1 }],
    });
  });

  it('o worker acrescenta os editais novos de todo perfil ativo, com ou sem e-mail, sem repetir', async () => {
    const { cookie } = await cadastrar();
    await criarPerfil(cookie, { palavrasChave: ['limpeza'], alertaEmail: false });
    await criarPerfil(cookie, { nome: 'Pausado', palavrasChave: ['pneus'], ativo: false });
    await criarEdital(client, { objeto: 'Material de limpeza' }); // publicado depois do perfil
    await criarEdital(client, { objeto: 'Pneus para frota' });

    expect(await objetos(cookie)).toEqual([]);
    expect(await casarNovidades({ db: client, log })).toMatchObject({ perfis: 1, novidades: 1 });
    expect(await objetos(cookie)).toEqual([['Material de limpeza', true]]);
    expect(await casarNovidades({ db: client, log })).toMatchObject({ novidades: 0 });
  });

  it('um edital que casa com dois perfis aparece uma vez só, com os dois nomes', async () => {
    await criarEdital(client, { objeto: 'Limpeza e conservação de prédios' });
    const { cookie } = await cadastrar();
    await criarPerfil(cookie, { palavrasChave: ['limpeza'] });
    await criarPerfil(cookie, { nome: 'Conservação', palavrasChave: ['conservação'] });

    const pagina = (await req('GET', '/novidades', cookie)).json();
    expect(pagina.total).toBe(1);
    expect(pagina.itens[0].perfis.map((p: { nome: string }) => p.nome)).toEqual([
      'Limpeza',
      'Conservação',
    ]);
    const r = await resumo(cookie);
    expect(r.naoVistas).toBe(1); // não conta duas vezes no menu
    expect(r.perfis.map((p: { naoVistas: number }) => p.naoVistas)).toEqual([1, 1]);
  });

  it('marca como visto um edital, um perfil ou tudo; os vistos vão para o fim da lista', async () => {
    const limpeza = await criarEdital(client, { objeto: 'Material de limpeza' });
    await criarEdital(client, { objeto: 'Serviço de limpeza' });
    await criarEdital(client, { objeto: 'Pneus para frota' });
    const { cookie } = await cadastrar();
    await criarPerfil(cookie, { palavrasChave: ['limpeza'] });
    const pneus = await criarPerfil(cookie, { nome: 'Frota', palavrasChave: ['pneus'] });

    const marcar = (corpo?: object) => req('POST', '/novidades/vistas', cookie, corpo);

    expect((await marcar({ editalId: limpeza })).json()).toEqual({ marcadas: 1 });
    const lista = await objetos(cookie);
    expect(lista.at(-1)).toEqual(['Material de limpeza', false]);
    expect((await resumo(cookie)).naoVistas).toBe(2);

    expect((await marcar({ perfilId: pneus.id })).json()).toEqual({ marcadas: 1 });
    expect((await resumo(cookie)).naoVistas).toBe(1);

    expect((await marcar()).json()).toEqual({ marcadas: 1 });
    expect((await resumo(cookie)).naoVistas).toBe(0);
    expect((await marcar({ outro: 1 })).statusCode).toBe(400);
  });

  it('filtra por perfil', async () => {
    await criarEdital(client, { objeto: 'Material de limpeza' });
    await criarEdital(client, { objeto: 'Pneus para frota' });
    const { cookie } = await cadastrar();
    await criarPerfil(cookie, { palavrasChave: ['limpeza'] });
    const frota = await criarPerfil(cookie, { nome: 'Frota', palavrasChave: ['pneus'] });

    expect(await objetos(cookie, `?perfil=${frota.id}`)).toEqual([['Pneus para frota', true]]);
    expect((await req('GET', '/novidades?perfil=abc', cookie)).statusCode).toBe(400);
  });

  it('editar o perfil tira o que não casa mais e mantém o visto do que continua casando', async () => {
    const limpeza = await criarEdital(client, { objeto: 'Material de limpeza' });
    await criarEdital(client, { objeto: 'Limpeza de vidros', uf: 'SC' });
    const { cookie } = await cadastrar();
    const perfil = await criarPerfil(cookie, { palavrasChave: ['limpeza'] });
    await req('POST', '/novidades/vistas', cookie, { editalId: limpeza });

    const res = await req('PUT', `/perfis/${perfil.id}`, cookie, {
      nome: 'Limpeza no PR',
      palavrasChave: ['limpeza'],
      ufs: ['PR'],
    });
    expect(res.statusCode).toBe(200);

    expect(await objetos(cookie)).toEqual([['Material de limpeza', false]]);
  });

  it('um usuário não vê nem marca as novidades de outro', async () => {
    const edital = await criarEdital(client, { objeto: 'Material de limpeza' });
    const ana = await cadastrar('ana@exemplo.com');
    const bia = await cadastrar('bia@exemplo.com');
    const perfilDaAna = await criarPerfil(ana.cookie, { palavrasChave: ['limpeza'] });

    expect(await objetos(bia.cookie)).toEqual([]);
    expect(await objetos(bia.cookie, `?perfil=${perfilDaAna.id}`)).toEqual([]);
    const tentativa = await req('POST', '/novidades/vistas', bia.cookie, { editalId: edital });
    expect(tentativa.json()).toEqual({ marcadas: 0 });
    expect((await resumo(ana.cookie)).naoVistas).toBe(1);
  });
});
