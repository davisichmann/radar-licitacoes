import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditalResumo, PaginaEditais } from './api/editais';
import { App } from './App';
import { agruparPorPrazo } from './components/PainelPrazos';

const emDias = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString();

function edital(dados: Partial<EditalResumo> = {}): EditalResumo {
  return {
    id: 1,
    numeroControlePncp: '01612441000107-1-000181/2026',
    objeto: 'AQUISIÇÃO DE MATERIAL DE LIMPEZA',
    orgao: { cnpj: '01612441000107', razaoSocial: 'MUNICIPIO DE BELA VISTA DO CAROBA' },
    uf: 'PR',
    municipio: 'Bela Vista da Caroba',
    modalidade: { id: 6, nome: 'Pregão - Eletrônico' },
    situacao: 'Divulgada no PNCP',
    valorEstimado: 167325,
    srp: true,
    dataPublicacao: emDias(-1),
    dataAberturaProposta: emDias(0),
    dataEncerramentoProposta: emDias(3),
    linkPncp: 'https://pncp.gov.br/app/editais/01612441000107/2026/181',
    ...dados,
  };
}

function pagina(itens: EditalResumo[], total = itens.length): PaginaEditais {
  return {
    itens,
    total,
    pagina: 1,
    porPagina: 20,
    totalPaginas: Math.max(1, Math.ceil(total / 20)),
  };
}

/** fetch falso: responde conforme a URL e guarda as URLs pedidas. */
function simularApi(responder: (url: URL) => { status?: number; corpo: unknown }) {
  const urls: URL[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (entrada: string) => {
      const url = new URL(entrada, 'http://localhost');
      urls.push(url);
      const { status = 200, corpo } = responder(url);
      return new Response(JSON.stringify(corpo), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    }),
  );
  return urls;
}

function renderizar() {
  // retry: false para os testes de erro não ficarem tentando de novo.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
}

beforeEach(() => window.history.replaceState(null, '', '/'));
afterEach(() => vi.unstubAllGlobals());

describe('tela de busca', () => {
  it('mostra o total de abertos no cabeçalho e a lista de editais', async () => {
    simularApi(() => ({ corpo: pagina([edital()], 1252) }));

    renderizar();

    expect(await screen.findByText('Aquisição de material de limpeza')).toBeInTheDocument();
    expect(screen.getAllByText('1.252').length).toBeGreaterThan(0);
    expect(screen.getByText('3')).toBeInTheDocument(); // dias até o prazo
  });

  it('busca depois que a pessoa para de digitar e guarda o texto na URL', async () => {
    const urls = simularApi(() => ({ corpo: pagina([edital()]) }));
    renderizar();
    await screen.findByText('Aquisição de material de limpeza');

    await userEvent.type(screen.getByRole('searchbox'), 'limpeza');

    await waitFor(() => expect(urls.some((u) => u.searchParams.get('q') === 'limpeza')).toBe(true));
    // Uma requisição para o texto completo, não uma por letra digitada.
    expect(urls.filter((u) => u.searchParams.has('q'))).toHaveLength(1);
    await waitFor(() => expect(window.location.search).toContain('q=limpeza'));
  });

  it('aplica o filtro de modalidade', async () => {
    const urls = simularApi(() => ({ corpo: pagina([edital()]) }));
    renderizar();
    await screen.findByText('Aquisição de material de limpeza');

    await userEvent.click(screen.getByRole('checkbox', { name: 'Dispensa' }));

    await waitFor(() => expect(urls.at(-1)?.searchParams.get('modalidade')).toBe('8'));
  });

  it('mostra o erro e permite tentar de novo', async () => {
    let falhar = true;
    simularApi(() =>
      falhar
        ? {
            status: 500,
            corpo: { erro: 'erro_interno', mensagem: 'Erro interno. Tente novamente.' },
          }
        : { corpo: pagina([edital()]) },
    );
    renderizar();

    expect(await screen.findByText('Não foi possível carregar os editais.')).toBeInTheDocument();
    falhar = false;
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(await screen.findByText('Aquisição de material de limpeza')).toBeInTheDocument();
  });

  it('abre o detalhe com o link oficial do PNCP', async () => {
    simularApi((url) =>
      url.pathname === '/api/editais/1'
        ? {
            corpo: {
              ...edital(),
              informacaoComplementar: 'Entrega em 30 dias',
              unidade: null,
              linkSistemaOrigem: null,
              dataAtualizacaoPncp: emDias(-1),
            },
          }
        : { corpo: pagina([edital()]) },
    );
    renderizar();

    await userEvent.click(await screen.findByText('Aquisição de material de limpeza'));

    expect(await screen.findByText('Entrega em 30 dias')).toBeInTheDocument();
    expect(screen.getByText('01.612.441/0001-07')).toBeInTheDocument();
    expect(screen.getByText('Ver edital no PNCP ↗').closest('a')).toHaveAttribute(
      'href',
      'https://pncp.gov.br/app/editais/01612441000107/2026/181',
    );
  });
});

describe('painel de prazos', () => {
  it('agrupa por faixa de prazo e pede a API ordenada por prazo', async () => {
    window.history.replaceState(null, '', '/?aba=prazos');
    const urls = simularApi(() => ({
      corpo: pagina([
        edital({ id: 1, objeto: 'Encerra hoje', dataEncerramentoProposta: emDias(0) }),
        edital({ id: 2, objeto: 'Encerra em 4 dias', dataEncerramentoProposta: emDias(4) }),
      ]),
    }));

    renderizar();

    const hoje = await screen.findByRole('region', { name: /Encerram hoje/ });
    expect(within(hoje).getByText('Encerra hoje')).toBeInTheDocument();
    const semana = screen.getByRole('region', { name: /próximos 7 dias/ });
    expect(within(semana).getByText('Encerra em 4 dias')).toBeInTheDocument();
    expect(urls.some((u) => u.searchParams.get('ordenar') === 'prazo')).toBe(true);
  });

  it('distribui os editais nas faixas certas', () => {
    const agora = new Date('2026-12-16T12:00:00-03:00');
    const grupos = agruparPorPrazo(
      [
        edital({ id: 1, dataEncerramentoProposta: '2026-12-16T18:00:00-03:00' }),
        edital({ id: 2, dataEncerramentoProposta: '2026-12-17T08:00:00-03:00' }),
        edital({ id: 3, dataEncerramentoProposta: '2026-12-30T08:00:00-03:00' }),
        edital({ id: 4, dataEncerramentoProposta: '2027-02-01T08:00:00-03:00' }),
      ],
      agora,
    );
    expect(grupos.map((g) => [g.id, g.editais.map((e) => e.id)])).toEqual([
      ['hoje', [1]],
      ['amanha', [2]],
      ['quinzena', [3]],
      ['depois', [4]],
    ]);
  });
});
