import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { loadEnv } from '../../config.js';
import { criarEdital, emDias } from '../../test/fabrica-editais.js';

const client = new pg.Client({ connectionString: loadEnv().DATABASE_URL });
const app = buildApp({ db: client });

beforeAll(() => client.connect());
afterAll(async () => {
  await app.close();
  await client.end();
});
beforeEach(() => client.query('BEGIN'));
afterEach(() => client.query('ROLLBACK'));

async function buscar(query = '') {
  const res = await app.inject({ method: 'GET', url: `/editais${query}` });
  return { status: res.statusCode, corpo: res.json() };
}

const objetos = (corpo: { itens: Array<{ objeto: string }> }) => corpo.itens.map((i) => i.objeto);

describe('GET /editais', () => {
  it('busca por texto ignorando acentos e ordena por relevância', async () => {
    await criarEdital(client, { objeto: 'Serviço de limpeza predial' });
    await criarEdital(client, {
      objeto: 'Material de limpeza e higiene',
      informacaoComplementar: 'Itens de limpeza para escolas',
    });
    await criarEdital(client, { objeto: 'Aquisição de pneus' });

    const { status, corpo } = await buscar('?q=limpeza');

    expect(status).toBe(200);
    // "limpeza" aparece duas vezes no segundo edital: ele vem primeiro.
    expect(objetos(corpo)).toEqual(['Material de limpeza e higiene', 'Serviço de limpeza predial']);
    expect(corpo.total).toBe(2);
  });

  it('sem texto, ordena pelo prazo mais próximo (painel de prazos)', async () => {
    await criarEdital(client, {
      objeto: 'Encerra em 20 dias',
      dataEncerramentoProposta: emDias(20),
    });
    await criarEdital(client, { objeto: 'Encerra em 2 dias', dataEncerramentoProposta: emDias(2) });

    const { corpo } = await buscar();

    expect(objetos(corpo)).toEqual(['Encerra em 2 dias', 'Encerra em 20 dias']);
  });

  it('por padrão mostra só os abertos: tira encerrados, suspensos e contratações diretas sem prazo', async () => {
    await criarEdital(client, { objeto: 'Aberto' });
    await criarEdital(client, { objeto: 'Encerrado', dataEncerramentoProposta: emDias(-1) });
    await criarEdital(client, { objeto: 'Suspenso', situacaoId: 4, situacaoNome: 'Suspensa' });
    await criarEdital(client, { objeto: 'Contratação direta', dataEncerramentoProposta: null });

    expect(objetos((await buscar()).corpo)).toEqual(['Aberto']);
    expect((await buscar('?abertos=false')).corpo.total).toBe(4);
  });

  it('filtra por UF e modalidade (aceita listas separadas por vírgula)', async () => {
    await criarEdital(client, { objeto: 'Pregão PR', uf: 'PR' });
    await criarEdital(client, {
      objeto: 'Dispensa SC',
      uf: 'SC',
      modalidadeId: 8,
      modalidadeNome: 'Dispensa',
    });
    await criarEdital(client, { objeto: 'Pregão SP', uf: 'SP' });

    expect(objetos((await buscar('?uf=pr,sc&ordenar=publicacao')).corpo).sort()).toEqual([
      'Dispensa SC',
      'Pregão PR',
    ]);
    expect(objetos((await buscar('?modalidade=8')).corpo)).toEqual(['Dispensa SC']);
  });

  it('filtra por faixa de valor, incluindo ou não os sigilosos', async () => {
    await criarEdital(client, { objeto: 'Pequeno', valorEstimado: 5_000 });
    await criarEdital(client, { objeto: 'Médio', valorEstimado: 50_000 });
    await criarEdital(client, { objeto: 'Grande', valorEstimado: 500_000 });
    await criarEdital(client, { objeto: 'Sigiloso', valorEstimado: null });

    expect(objetos((await buscar('?valorMin=10000&valorMax=100000&ordenar=valor')).corpo)).toEqual([
      'Médio',
      'Sigiloso',
    ]);
    expect(
      objetos((await buscar('?valorMin=10000&valorMax=100000&incluirSemValor=false')).corpo),
    ).toEqual(['Médio']);
  });

  it('pagina sem repetir nem pular editais', async () => {
    const prazo = emDias(5); // mesmo prazo para todos: o desempate pelo id garante a ordem
    for (let i = 1; i <= 5; i++)
      await criarEdital(client, { objeto: `Edital ${i}`, dataEncerramentoProposta: prazo });

    const p1 = (await buscar('?porPagina=2&pagina=1')).corpo;
    const p2 = (await buscar('?porPagina=2&pagina=2')).corpo;
    const p3 = (await buscar('?porPagina=2&pagina=3')).corpo;
    const alemDoFim = (await buscar('?porPagina=2&pagina=9')).corpo;

    expect([...objetos(p1), ...objetos(p2), ...objetos(p3)]).toEqual([
      'Edital 1',
      'Edital 2',
      'Edital 3',
      'Edital 4',
      'Edital 5',
    ]);
    expect(p1).toMatchObject({ total: 5, totalPaginas: 3, pagina: 1, porPagina: 2 });
    expect(alemDoFim).toMatchObject({ itens: [], total: 5, totalPaginas: 3 });
  });

  it('devolve os campos que o front precisa, com o link oficial do PNCP', async () => {
    await criarEdital(client, {
      orgaoCnpj: '01612441000107',
      anoCompra: 2026,
      sequencialCompra: 181,
    });

    const [item] = (await buscar()).corpo.itens;

    expect(item).toMatchObject({
      orgao: { cnpj: '01612441000107', razaoSocial: 'MUNICIPIO DE TESTE' },
      modalidade: { id: 6, nome: 'Pregão - Eletrônico' },
      valorEstimado: 10000,
      linkPncp: 'https://pncp.gov.br/app/editais/01612441000107/2026/181',
    });
    expect(item.dataEncerramentoProposta).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it.each([
    ['?uf=XX', 'uf.0'],
    ['?valorMin=500&valorMax=100', 'valorMin'],
    ['?porPagina=500', 'porPagina'],
    ['?abertos=talvez', 'abertos'],
    ['?ordenar=aleatorio', 'ordenar'],
  ])('responde 400 com detalhes para parâmetro inválido: %s', async (query, campo) => {
    const { status, corpo } = await buscar(query);

    expect(status).toBe(400);
    expect(corpo.erro).toBe('parametros_invalidos');
    expect(corpo.detalhes.map((d: { campo: string }) => d.campo)).toContain(campo);
  });

  it('trata texto malicioso como texto comum (sem SQL injection)', async () => {
    await criarEdital(client);
    const { status, corpo } = await buscar(`?q=${encodeURIComponent("'; DROP TABLE editais; --")}`);

    expect(status).toBe(200);
    expect(corpo.total).toBe(0);
    expect((await buscar()).corpo.total).toBe(1); // a tabela continua lá
  });
});

describe('GET /editais/:id', () => {
  it('devolve o detalhe do edital', async () => {
    const id = await criarEdital(client, { informacaoComplementar: 'Entrega em 30 dias' });

    const res = await app.inject({ method: 'GET', url: `/editais/${id}` });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id, informacaoComplementar: 'Entrega em 30 dias' });
  });

  it('responde 404 quando não existe e 400 quando o id é inválido', async () => {
    expect((await app.inject({ method: 'GET', url: '/editais/999999999' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/editais/abc' })).statusCode).toBe(400);
  });
});
