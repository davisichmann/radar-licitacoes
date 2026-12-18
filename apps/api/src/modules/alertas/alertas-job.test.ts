import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadEnv } from '../../config.js';
import { criarEdital, emDias } from '../../test/fabrica-editais.js';
import { salvarCnae } from '../cnaes/cnaes-repository.js';
import { perfilSchema } from '../perfis/perfil-schema.js';
import { criarPerfil } from '../perfis/perfis-repository.js';
import { MAX_TENTATIVAS } from './alertas-repository.js';
import { executarAlertas } from './alertas-job.js';
import { tokenDeDescadastro } from './descadastro.js';
import type { Email, EnviarEmail } from './email.js';

const client = new pg.Client({ connectionString: loadEnv().DATABASE_URL });
beforeAll(() => client.connect());
afterAll(() => client.end());
beforeEach(() => client.query('BEGIN'));
afterEach(() => client.query('ROLLBACK'));

const log = { info: () => {}, warn: () => {}, error: () => {} };
const SEGREDO = 'segredo-de-teste-com-pelo-menos-32-caracteres';

/** "Caixa de saída" falsa: guarda os e-mails em vez de mandar. */
function caixaDeSaida() {
  const enviados: Email[] = [];
  const enviar: EnviarEmail = async (email) => {
    enviados.push(email);
  };
  return { enviados, enviar };
}

const rodar = (enviar: EnviarEmail) =>
  executarAlertas({ db: client, enviar, appUrl: 'https://radar.exemplo', segredo: SEGREDO, log });

let usuarios = 0;
async function criarUsuario(nome = 'Ana Souza') {
  usuarios++;
  const { rows } = await client.query<{ id: string }>(
    `INSERT INTO usuarios (nome, email, senha_hash) VALUES ($1, $2, 'x') RETURNING id`,
    [nome, `usuario${usuarios}@exemplo.com`],
  );
  return Number(rows[0]!.id);
}

async function perfil(usuarioId: number, dados: Record<string, unknown>) {
  return criarPerfil(client, usuarioId, perfilSchema.parse({ nome: 'Limpeza', ...dados }));
}

async function statusDosAlertas() {
  const { rows } = await client.query<{ status: string; tentativas: number }>(
    'SELECT status, tentativas FROM alertas ORDER BY id',
  );
  return rows;
}

describe('alertas por e-mail', () => {
  it('manda um e-mail por usuário com os editais que casam, e não repete na execução seguinte', async () => {
    const ana = await criarUsuario();
    await perfil(ana, { palavrasChave: ['limpeza'] });
    const casa = await criarEdital(client, { objeto: 'Aquisição de material de limpeza' });
    await criarEdital(client, { objeto: 'Aquisição de pneus' });
    const caixa = caixaDeSaida();

    const resumo = await rodar(caixa.enviar);

    expect(resumo).toMatchObject({ alertasNovos: 1, emailsEnviados: 1, emailsComFalha: 0 });
    expect(caixa.enviados).toHaveLength(1);
    expect(caixa.enviados[0]!.para).toBe(`usuario${usuarios}@exemplo.com`);
    expect(caixa.enviados[0]!.assunto).toBe('1 edital novo para "Limpeza"');
    expect(caixa.enviados[0]!.html).toContain(`https://radar.exemplo/?edital=${casa}`);
    expect(caixa.enviados[0]!.texto).not.toContain('pneus');
    expect(await statusDosAlertas()).toEqual([{ status: 'enviado', tentativas: 1 }]);
    // Link de descadastro assinado para este usuário, no rodapé e no cabeçalho do Gmail.
    const token = encodeURIComponent(tokenDeDescadastro(SEGREDO, ana));
    expect(caixa.enviados[0]!.texto).toContain(`https://radar.exemplo/descadastrar?t=${token}`);
    expect(caixa.enviados[0]!.cabecalhos).toEqual({
      'List-Unsubscribe': `<https://radar.exemplo/api/alertas/descadastrar?t=${token}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    });

    // Segunda execução: nada novo, nada enviado.
    const segunda = await rodar(caixa.enviar);
    expect(segunda).toMatchObject({ alertasNovos: 0, emailsEnviados: 0 });
    expect(caixa.enviados).toHaveLength(1);
  });

  it('avisa na execução seguinte só o edital que chegou depois', async () => {
    const ana = await criarUsuario();
    await perfil(ana, { palavrasChave: ['limpeza'] });
    await criarEdital(client, { objeto: 'Material de limpeza' });
    const caixa = caixaDeSaida();
    await rodar(caixa.enviar);

    await criarEdital(client, { objeto: 'Serviços de limpeza predial' });
    await rodar(caixa.enviar);

    expect(caixa.enviados).toHaveLength(2);
    expect(caixa.enviados[1]!.texto).toContain('Serviços de limpeza predial');
    expect(caixa.enviados[1]!.texto).not.toContain('Material de limpeza');
  });

  it('aplica os filtros do perfil: estado e faixa de valor (valor sigiloso continua entrando)', async () => {
    const ana = await criarUsuario();
    await perfil(ana, { palavrasChave: ['limpeza'], ufs: ['SC'], valorMaximo: 50_000 });
    await criarEdital(client, { objeto: 'Limpeza A', uf: 'SC', valorEstimado: 40_000 });
    await criarEdital(client, { objeto: 'Limpeza B', uf: 'SC', valorEstimado: null });
    await criarEdital(client, { objeto: 'Limpeza C', uf: 'PR', valorEstimado: 40_000 });
    await criarEdital(client, { objeto: 'Limpeza D', uf: 'SC', valorEstimado: 90_000 });
    await criarEdital(client, {
      objeto: 'Limpeza E',
      uf: 'SC',
      dataEncerramentoProposta: emDias(-1), // já fechou
    });
    const caixa = caixaDeSaida();

    await rodar(caixa.enviar);

    const texto = caixa.enviados[0]!.texto;
    expect(texto).toContain('Limpeza A');
    expect(texto).toContain('Limpeza B');
    expect(texto).not.toMatch(/Limpeza [CDE]/);
  });

  it('junta os perfis do mesmo usuário num e-mail só', async () => {
    const ana = await criarUsuario();
    await perfil(ana, { nome: 'Limpeza', palavrasChave: ['limpeza'] });
    await perfil(ana, { nome: 'Informática', palavrasChave: ['notebooks'] });
    await criarEdital(client, { objeto: 'Material de limpeza' });
    await criarEdital(client, { objeto: 'Aquisição de notebooks' });
    const caixa = caixaDeSaida();

    await rodar(caixa.enviar);

    expect(caixa.enviados).toHaveLength(1);
    expect(caixa.enviados[0]!.assunto).toBe('2 editais novos nos seus perfis');
    expect(caixa.enviados[0]!.texto).toContain('== Limpeza (1 edital novo) ==');
    expect(caixa.enviados[0]!.texto).toContain('== Informática (1 edital novo) ==');
  });

  it('não avisa perfis pausados ou com e-mail desligado', async () => {
    const ana = await criarUsuario();
    await perfil(ana, { palavrasChave: ['limpeza'], ativo: false });
    await perfil(ana, { palavrasChave: ['limpeza'], alertaEmail: false });
    await criarEdital(client, { objeto: 'Material de limpeza' });
    const caixa = caixaDeSaida();

    const resumo = await rodar(caixa.enviar);

    expect(resumo.perfis).toBe(0);
    expect(caixa.enviados).toHaveLength(0);
  });

  it('usa as sugestões do CNAE quando o perfil não tem palavras-chave', async () => {
    await salvarCnae(client, {
      codigo: '8121400',
      descricao: 'LIMPEZA EM PRÉDIOS E EM DOMICÍLIOS',
      atividades: [],
      sugestoes: ['limpeza predial'],
    });
    await salvarCnae(client, {
      codigo: '9999999',
      descricao: 'SEM SUGESTÕES',
      atividades: [],
      sugestoes: [],
    });
    const ana = await criarUsuario();
    await perfil(ana, { cnaes: ['8121400'] });
    await perfil(ana, { nome: 'Sem termos', cnaes: ['9999999'] });
    await criarEdital(client, { objeto: 'Serviços de limpeza predial' });
    await criarEdital(client, { objeto: 'Aquisição de pneus' });
    const caixa = caixaDeSaida();

    const resumo = await rodar(caixa.enviar);

    // O perfil sem termos é ignorado: senão casaria com todos os editais abertos.
    expect(resumo.alertasNovos).toBe(1);
    expect(caixa.enviados[0]!.texto).toContain('limpeza predial');
    expect(caixa.enviados[0]!.texto).not.toContain('Sem termos');
  });

  it('quando o envio falha, tenta de novo na próxima execução, até o limite', async () => {
    const ana = await criarUsuario();
    await perfil(ana, { palavrasChave: ['limpeza'] });
    await criarEdital(client, { objeto: 'Material de limpeza' });
    const falhar: EnviarEmail = async () => {
      throw new Error('SMTP fora do ar');
    };

    const resumo = await rodar(falhar);
    expect(resumo).toMatchObject({ emailsEnviados: 0, emailsComFalha: 1 });
    expect(await statusDosAlertas()).toEqual([{ status: 'pendente', tentativas: 1 }]);

    // Voltou: o pendente sai na execução seguinte.
    const caixa = caixaDeSaida();
    await rodar(caixa.enviar);
    expect(caixa.enviados).toHaveLength(1);
    expect(await statusDosAlertas()).toEqual([{ status: 'enviado', tentativas: 2 }]);
  });

  it(`desiste depois de ${MAX_TENTATIVAS} falhas`, async () => {
    const ana = await criarUsuario();
    await perfil(ana, { palavrasChave: ['limpeza'] });
    await criarEdital(client, { objeto: 'Material de limpeza' });
    const falhar: EnviarEmail = async () => {
      throw new Error('caixa inexistente');
    };

    for (let i = 0; i < MAX_TENTATIVAS; i++) await rodar(falhar);

    expect(await statusDosAlertas()).toEqual([{ status: 'falhou', tentativas: MAX_TENTATIVAS }]);
    const caixa = caixaDeSaida();
    await rodar(caixa.enviar);
    expect(caixa.enviados).toHaveLength(0);
  });

  it('descarta o pendente cujo prazo acabou antes do envio, ou cujo perfil foi pausado', async () => {
    const ana = await criarUsuario();
    const p = await perfil(ana, { palavrasChave: ['limpeza', 'pneus'] });
    const edital = await criarEdital(client, { objeto: 'Material de limpeza' });
    await criarEdital(client, { objeto: 'Aquisição de pneus' });
    await rodar(async () => {
      throw new Error('SMTP fora do ar');
    });

    await client.query(
      `UPDATE editais SET data_encerramento_proposta = now() - interval '1 hour' WHERE id = $1`,
      [edital],
    );
    await client.query('UPDATE perfis SET ativo = false WHERE id = $1', [p.id]);
    const caixa = caixaDeSaida();
    const resumo = await rodar(caixa.enviar);

    expect(resumo.descartados).toBe(2);
    expect(caixa.enviados).toHaveLength(0);
    expect((await statusDosAlertas()).map((a) => a.status)).toEqual(['descartado', 'descartado']);
  });

  it('um usuário com problema não impede o e-mail dos outros', async () => {
    const ana = await criarUsuario('Ana');
    const bia = await criarUsuario('Bia');
    await perfil(ana, { palavrasChave: ['limpeza'] });
    await perfil(bia, { palavrasChave: ['limpeza'] });
    await criarEdital(client, { objeto: 'Material de limpeza' });
    const enviados: string[] = [];
    const enviar: EnviarEmail = async (email) => {
      if (email.texto.startsWith('Olá, Ana')) throw new Error('caixa cheia');
      enviados.push(email.para);
    };

    const resumo = await rodar(enviar);

    expect(resumo).toMatchObject({ emailsEnviados: 1, emailsComFalha: 1 });
    expect(enviados).toHaveLength(1);
  });
});
