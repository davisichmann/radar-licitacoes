import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadEnv } from '../config.js';

// Cada teste roda dentro de uma transação que é desfeita no final (ROLLBACK),
// então nada fica gravado no banco e um teste não interfere no outro.
const client = new pg.Client({ connectionString: loadEnv().DATABASE_URL });

beforeAll(() => client.connect());
afterAll(() => client.end());
beforeEach(() => client.query('BEGIN'));
afterEach(() => client.query('ROLLBACK'));

async function inserirEdital(objeto: string, numeroControle = '01612441000107-1-000181/2026') {
  const { rows } = await client.query<{ id: string }>(
    `INSERT INTO editais (
       numero_controle_pncp, orgao_cnpj, orgao_razao_social, ano_compra, sequencial_compra,
       uf, modalidade_id, modalidade_nome, situacao_id, situacao_nome, objeto,
       data_publicacao, data_atualizacao_pncp, payload
     ) VALUES ($1, '01612441000107', 'MUNICIPIO DE BELA VISTA DO CAROBA', 2026, 181,
       'PR', 6, 'Pregão - Eletrônico', 1, 'Divulgada no PNCP', $2,
       now(), now(), '{}')
     RETURNING id`,
    [numeroControle, objeto],
  );
  return rows[0]!.id;
}

async function buscar(termo: string) {
  const { rows } = await client.query<{ objeto: string }>(
    `SELECT objeto FROM editais WHERE busca @@ websearch_to_tsquery('pt_br_unaccent', $1)`,
    [termo],
  );
  return rows.map((r) => r.objeto);
}

describe('busca textual de editais', () => {
  const objeto =
    'AQUISIÇÃO DE UTENSÍLIOS, ELETRODOMÉSTICOS, ELETRÔNICOS E MOVEIS DESTINADO A SECRETARIA MUNICIPAL DE EDUCAÇÃO';

  it('ignora acentos e maiúsculas', async () => {
    await inserirEdital(objeto);
    expect(await buscar('eletrodomesticos')).toEqual([objeto]);
  });

  it('encontra variações da mesma palavra (singular/plural)', async () => {
    await inserirEdital(objeto);
    expect(await buscar('eletrodoméstico')).toEqual([objeto]);
    expect(await buscar('utensilio')).toEqual([objeto]);
  });

  it('aceita frase exata e exclusão, como no Google', async () => {
    await inserirEdital(objeto);
    expect(await buscar('"secretaria municipal"')).toEqual([objeto]);
    expect(await buscar('eletrodomesticos -educação')).toEqual([]);
  });
});

describe('regras de integridade', () => {
  it('não permite o mesmo edital do PNCP duas vezes', async () => {
    await inserirEdital('Compra de papel');
    await expect(inserirEdital('Compra de papel')).rejects.toThrow(
      /editais_numero_controle_pncp_key/,
    );
  });

  it('não permite perfil sem palavra-chave nem CNAE', async () => {
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO usuarios (nome, email, senha_hash) VALUES ('Ana', 'ana@exemplo.com', 'x') RETURNING id`,
    );
    await expect(
      client.query(`INSERT INTO perfis (usuario_id, nome) VALUES ($1, 'vazio')`, [rows[0]!.id]),
    ).rejects.toThrow(/perfis_tem_criterio/);
  });

  it('não gera alerta duplicado para o mesmo perfil, edital e canal', async () => {
    const editalId = await inserirEdital('Compra de papel');
    const usuario = await client.query<{ id: string }>(
      `INSERT INTO usuarios (nome, email, senha_hash) VALUES ('Ana', 'ana@exemplo.com', 'x') RETURNING id`,
    );
    const perfil = await client.query<{ id: string }>(
      `INSERT INTO perfis (usuario_id, nome, palavras_chave) VALUES ($1, 'Papelaria', '{papel}') RETURNING id`,
      [usuario.rows[0]!.id],
    );
    const inserirAlerta = () =>
      client.query(`INSERT INTO alertas (perfil_id, edital_id, canal) VALUES ($1, $2, 'email')`, [
        perfil.rows[0]!.id,
        editalId,
      ]);

    await inserirAlerta();
    await expect(inserirAlerta()).rejects.toThrow(/alertas_unico/);
  });
});
