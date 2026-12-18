import { describe, expect, it } from 'vitest';
import type { EditalResumo } from '../editais/busca/busca-repository.js';
import {
  assuntoDoEmail,
  escapar,
  linkDaBusca,
  MAX_EDITAIS_POR_PERFIL,
  montarEmailDeAlerta,
  resumir,
  type PerfilDoEmail,
} from './email-alerta.js';

function edital(id: number, dados: Partial<EditalResumo> = {}): EditalResumo {
  return {
    id,
    numeroControlePncp: `x-${id}`,
    objeto: 'AQUISIÇÃO DE MATERIAL DE LIMPEZA PARA AS ESCOLAS',
    orgao: { cnpj: '00000000000191', razaoSocial: 'MUNICIPIO DE TESTE' },
    uf: 'PR',
    municipio: 'Curitiba',
    modalidade: { id: 6, nome: 'Pregão - Eletrônico' },
    situacao: 'Divulgada no PNCP',
    valorEstimado: 167325.5,
    srp: false,
    dataPublicacao: '2026-12-16T12:00:00Z',
    dataAberturaProposta: null,
    dataEncerramentoProposta: '2026-12-30T12:00:00Z', // 09:00 em Brasília
    linkPncp: 'https://pncp.gov.br/app/editais/x',
    ...dados,
  };
}

const perfil = (dados: Partial<PerfilDoEmail> = {}): PerfilDoEmail => ({
  nome: 'Limpeza',
  editais: [edital(1)],
  linkBusca: 'https://radar.exemplo/?q=limpeza',
  ...dados,
});

const montar = (perfis: PerfilDoEmail[]) =>
  montarEmailDeAlerta({
    usuario: { nome: 'Ana Souza', email: 'ana@exemplo.com' },
    perfis,
    appUrl: 'https://radar.exemplo',
    descadastro: {
      pagina: 'https://radar.exemplo/descadastrar?t=abc',
      umClique: 'https://radar.exemplo/api/alertas/descadastrar?t=abc',
    },
    agora: new Date('2026-12-17T10:00:00Z'),
  });

describe('e-mail de alerta', () => {
  it('monta assunto, saudação, prazo e valor no padrão brasileiro', () => {
    const email = montar([perfil()]);

    expect(email.para).toBe('ana@exemplo.com');
    expect(email.assunto).toBe('1 edital novo para "Limpeza"');
    expect(email.texto).toContain('Olá, Ana.');
    expect(email.texto).toContain('Aquisição de material de limpeza para as escolas'); // sem CAIXA ALTA
    expect(email.texto).toContain('até 30/12, 09:00');
    expect(email.texto).toContain('R$ 167.325,50');
    expect(email.html).toContain('Edição de 17 de dezembro de 2026');
    expect(email.html).toContain('https://radar.exemplo/?edital=1');
  });

  it('escapa o texto vindo do banco: um objeto com HTML não vira HTML no e-mail', () => {
    const email = montar([
      perfil({
        nome: 'Perfil <b>',
        editais: [edital(1, { objeto: '<img src=x onerror=alert(1)>' })],
      }),
    ]);

    expect(email.html).not.toContain('<img src=x');
    expect(email.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(email.html).toContain('Perfil &lt;b&gt;');
    expect(escapar(`"a" & 'b'`)).toBe('&quot;a&quot; &amp; &#39;b&#39;');
  });

  it(`mostra até ${MAX_EDITAIS_POR_PERFIL} editais por perfil e aponta o resto para o site`, () => {
    const muitos = Array.from({ length: MAX_EDITAIS_POR_PERFIL + 3 }, (_, i) => edital(i + 1));
    const email = montar([perfil({ editais: muitos })]);

    expect(email.html.match(/\?edital=/g)).toHaveLength(MAX_EDITAIS_POR_PERFIL);
    expect(email.texto).toContain('Ver mais 3 editais: https://radar.exemplo/?q=limpeza');
    expect(email.assunto).toBe(`${MAX_EDITAIS_POR_PERFIL + 3} editais novos para "Limpeza"`);
  });

  it('corta objetos muito longos sem partir palavra', () => {
    const longo = 'Contratação de empresa especializada '.repeat(10);
    const curto = resumir(longo, 60);

    expect(curto.length).toBeLessThanOrEqual(61);
    expect(curto).toBe('Contratação de empresa especializada Contratação de empresa…');
    expect(resumir('Material de limpeza', 60)).toBe('Material de limpeza');
  });

  it('com vários perfis, o assunto soma os editais', () => {
    expect(
      assuntoDoEmail([perfil(), perfil({ nome: 'TI', editais: [edital(2), edital(3)] })]),
    ).toBe('3 editais novos nos seus perfis');
  });

  it('o link "ver todos" abre a busca do site com os filtros do perfil', () => {
    const link = linkDaBusca('https://radar.exemplo', {
      q: 'limpeza OR faxina',
      uf: ['PR', 'SC'],
      modalidade: [6],
      valorMax: 50000,
      incluirSemValor: true,
      abertos: true,
      ordenar: 'relevancia',
    });
    const url = new URL(link);

    expect(url.searchParams.get('q')).toBe('limpeza OR faxina');
    expect(url.searchParams.get('uf')).toBe('PR,SC');
    expect(url.searchParams.get('modalidade')).toBe('6');
    expect(url.searchParams.get('valorMax')).toBe('50000');
    expect(url.searchParams.has('valorMin')).toBe(false);
    expect(url.searchParams.get('ordenar')).toBe('prazo');
  });
});
