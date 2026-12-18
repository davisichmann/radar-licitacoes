import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../test/fixtures/pncp-contratacao.json' with { type: 'json' };
import { loadEnv } from '../../config.js';
import { coletarPublicacoes, type FonteContratacoes } from './coletor.js';
import type { PaginaPncp } from './pncp/pncp-client.js';

const client = new pg.Client({ connectionString: loadEnv().DATABASE_URL });
beforeAll(() => client.connect());
afterAll(() => client.end());
beforeEach(() => client.query('BEGIN'));
afterEach(() => client.query('ROLLBACK'));

/** Fonte falsa: devolve os itens dados como uma única página, só para a modalidade 6. */
function fonteCom(itens: unknown[]): FonteContratacoes {
  return {
    async *contratacoesPublicadas({ modalidade }) {
      if (modalidade !== 6) return;
      const pagina: PaginaPncp = {
        numeroPagina: 1,
        totalPaginas: 1,
        totalRegistros: itens.length,
        itens,
      };
      yield pagina;
    },
  };
}

const periodo = { dataInicial: '2026-12-10', dataFinal: '2026-12-10' };

async function buscarEdital() {
  const { rows } = await client.query(
    `SELECT situacao_nome, data_encerramento_proposta, valor_estimado::float AS valor
       FROM editais WHERE numero_controle_pncp = $1`,
    [fixture.numeroControlePNCP],
  );
  return rows;
}

describe('coletarPublicacoes', () => {
  it('grava os editais válidos, ignora os inválidos e registra a coleta', async () => {
    const invalido = { ...fixture, numeroControlePNCP: 'x', orgaoEntidade: { cnpj: 'abc' } };

    const resumo = await coletarPublicacoes({
      db: client,
      fonte: fonteCom([fixture, invalido]),
      ...periodo,
    });

    expect(resumo).toMatchObject({ inseridos: 1, atualizados: 0, inalterados: 0, invalidos: 1 });
    const [edital] = await buscarEdital();
    expect(edital.valor).toBe(167325);
    // 08:00 em Brasília = 11:00 UTC
    expect(edital.data_encerramento_proposta.toISOString()).toBe('2026-12-18T11:00:01.000Z');

    const { rows: coletas } = await client.query(
      `SELECT status, registros FROM coletas WHERE id = $1`,
      [resumo.coletaId],
    );
    expect(coletas[0]).toEqual({ status: 'sucesso', registros: 1 });
  });

  it('é idempotente: coletar de novo o mesmo dado não duplica nem reescreve', async () => {
    await coletarPublicacoes({ db: client, fonte: fonteCom([fixture]), ...periodo });
    const resumo = await coletarPublicacoes({ db: client, fonte: fonteCom([fixture]), ...periodo });

    expect(resumo).toMatchObject({ inseridos: 0, atualizados: 0, inalterados: 1 });
    expect(await buscarEdital()).toHaveLength(1);
  });

  it('atualiza o edital quando o PNCP traz uma versão mais nova', async () => {
    await coletarPublicacoes({ db: client, fonte: fonteCom([fixture]), ...periodo });
    const suspenso = {
      ...fixture,
      situacaoCompraNome: 'Suspensa',
      situacaoCompraId: 3,
      dataAtualizacaoGlobal: '2026-12-12T10:00:00',
    };

    const resumo = await coletarPublicacoes({
      db: client,
      fonte: fonteCom([suspenso]),
      ...periodo,
    });

    expect(resumo.atualizados).toBe(1);
    expect((await buscarEdital())[0].situacao_nome).toBe('Suspensa');
  });

  it('não sobrescreve com uma versão mais antiga', async () => {
    const novo = {
      ...fixture,
      situacaoCompraNome: 'Suspensa',
      dataAtualizacaoGlobal: '2026-12-12T10:00:00',
    };
    await coletarPublicacoes({ db: client, fonte: fonteCom([novo]), ...periodo });

    const resumo = await coletarPublicacoes({ db: client, fonte: fonteCom([fixture]), ...periodo });

    expect(resumo.inalterados).toBe(1);
    expect((await buscarEdital())[0].situacao_nome).toBe('Suspensa');
  });

  it('marca a coleta como falha quando a fonte quebra, mantendo o que já gravou', async () => {
    const fonte: FonteContratacoes = {
      async *contratacoesPublicadas() {
        yield { numeroPagina: 1, totalPaginas: 2, totalRegistros: 2, itens: [fixture] };
        throw new Error('PNCP fora do ar');
      },
    };

    await expect(
      coletarPublicacoes({ db: client, fonte, ...periodo, modalidades: [6] }),
    ).rejects.toThrow('PNCP fora do ar');

    const { rows } = await client.query(
      `SELECT status, registros, erro FROM coletas ORDER BY id DESC LIMIT 1`,
    );
    expect(rows[0]).toMatchObject({ status: 'falha', registros: 1 });
    expect(rows[0].erro).toMatch(/PNCP fora do ar/);
    expect(await buscarEdital()).toHaveLength(1);
  });
});
