import { describe, expect, it } from 'vitest';
import { usarAppDeTeste } from '../../test/app-de-teste.js';
import { criarEdital, emDias } from '../../test/fabrica-editais.js';
import { MAX_SALVOS } from './salvos-repository.js';

const { app, client, cadastrar } = usarAppDeTeste();

const req = (method: 'GET' | 'PUT' | 'DELETE', url: string, cookie?: string) =>
  app.inject({ method, url, headers: cookie ? { cookie } : {} });

const objetos = async (cookie: string) =>
  (await req('GET', '/salvos', cookie))
    .json()
    .itens.map((s: { objeto: string; recebendoPropostas: boolean }) => [
      s.objeto,
      s.recebendoPropostas,
    ]);

describe('editais salvos', () => {
  it('exige login', async () => {
    expect((await req('GET', '/salvos')).statusCode).toBe(401);
    expect((await req('PUT', '/salvos/1')).statusCode).toBe(401);
    expect((await req('DELETE', '/salvos/1')).statusCode).toBe(401);
  });

  it('salva e remove; repetir qualquer um dos dois não muda nada nem dá erro', async () => {
    const id = await criarEdital(client, { objeto: 'Material de limpeza' });
    const { cookie } = await cadastrar();

    expect((await req('PUT', `/salvos/${id}`, cookie)).statusCode).toBe(204);
    expect((await req('PUT', `/salvos/${id}`, cookie)).statusCode).toBe(204);
    expect(await objetos(cookie)).toEqual([['Material de limpeza', true]]);

    expect((await req('DELETE', `/salvos/${id}`, cookie)).statusCode).toBe(204);
    expect((await req('DELETE', `/salvos/${id}`, cookie)).statusCode).toBe(204);
    expect(await objetos(cookie)).toEqual([]);
  });

  it('valida o id e responde 404 para edital que não existe', async () => {
    const { cookie } = await cadastrar();
    expect((await req('PUT', '/salvos/abc', cookie)).statusCode).toBe(400);
    expect((await req('PUT', '/salvos/999999999', cookie)).statusCode).toBe(404);
  });

  it('lista os abertos pelo prazo mais curto e depois os encerrados', async () => {
    const { cookie } = await cadastrar();
    const ids = [
      await criarEdital(client, { objeto: 'Prazo longo', dataEncerramentoProposta: emDias(20) }),
      await criarEdital(client, {
        objeto: 'Encerrado há muito',
        dataEncerramentoProposta: emDias(-10),
      }),
      await criarEdital(client, { objeto: 'Prazo curto', dataEncerramentoProposta: emDias(2) }),
      await criarEdital(client, { objeto: 'Encerrou ontem', dataEncerramentoProposta: emDias(-1) }),
      await criarEdital(client, { objeto: 'Suspenso', situacaoId: 3, situacaoNome: 'Suspensa' }),
    ];
    for (const id of ids) await req('PUT', `/salvos/${id}`, cookie);

    expect(await objetos(cookie)).toEqual([
      ['Prazo curto', true],
      ['Prazo longo', true],
      ['Suspenso', false], // prazo no futuro, mas não recebe proposta
      ['Encerrou ontem', false],
      ['Encerrado há muito', false],
    ]);

    expect((await req('DELETE', '/salvos/encerrados', cookie)).json()).toEqual({ removidos: 3 });
    expect(await objetos(cookie)).toEqual([
      ['Prazo curto', true],
      ['Prazo longo', true],
    ]);
  });

  it('cada usuário tem a própria lista', async () => {
    const id = await criarEdital(client);
    const ana = await cadastrar('ana@exemplo.com');
    const bia = await cadastrar('bia@exemplo.com');
    await req('PUT', `/salvos/${id}`, ana.cookie);

    expect(await objetos(bia.cookie)).toEqual([]);
    await req('DELETE', `/salvos/${id}`, bia.cookie); // não mexe no da Ana
    await req('DELETE', '/salvos/encerrados', bia.cookie);
    expect(await objetos(ana.cookie)).toHaveLength(1);
  });

  it(`recusa passar de ${MAX_SALVOS} salvos`, async () => {
    const { cookie, usuario } = await cadastrar();
    const ultimo = await criarEdital(client);
    // Enche a lista direto no banco: criar 300 editais pela fábrica deixaria o teste lento.
    await client.query(
      `INSERT INTO editais_salvos (usuario_id, edital_id)
       SELECT $1, e.id FROM editais e WHERE e.id <> $2 LIMIT $3`,
      [usuario.id, ultimo, MAX_SALVOS],
    );
    const { rows } = await client.query<{ n: string }>(
      'SELECT count(*) AS n FROM editais_salvos WHERE usuario_id = $1',
      [usuario.id],
    );
    // O banco de teste pode ter menos editais que o limite: completa com novos.
    for (let n = Number(rows[0]!.n); n < MAX_SALVOS; n++) {
      await req('PUT', `/salvos/${await criarEdital(client)}`, cookie);
    }

    const res = await req('PUT', `/salvos/${ultimo}`, cookie);
    expect(res.statusCode).toBe(422);
    expect(res.json()).toMatchObject({ erro: 'limite_de_salvos' });
  });
});
