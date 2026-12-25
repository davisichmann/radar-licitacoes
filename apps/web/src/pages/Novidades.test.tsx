import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Novidade, ResumoNovidades } from '../api/novidades';
import { App } from '../App';

const emDias = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString();

function novidade(dados: Partial<Novidade> = {}): Novidade {
  return {
    id: 1,
    numeroControlePncp: '01612441000107-1-000181/2026',
    objeto: 'Aquisição de material de limpeza',
    orgao: { cnpj: '01612441000107', razaoSocial: 'MUNICIPIO DE BELA VISTA' },
    uf: 'PR',
    municipio: 'Bela Vista',
    modalidade: { id: 6, nome: 'Pregão - Eletrônico' },
    situacao: 'Divulgada no PNCP',
    valorEstimado: 167325,
    srp: false,
    dataPublicacao: emDias(-1),
    dataAberturaProposta: emDias(0),
    dataEncerramentoProposta: emDias(5),
    linkPncp: 'https://pncp.gov.br/app/editais/01612441000107/2026/181',
    novo: true,
    encontradoEm: emDias(0),
    perfis: [{ id: 7, nome: 'Limpeza' }],
    ...dados,
  };
}

interface Chamada {
  metodo: string;
  url: URL;
  corpo: unknown;
}

function simularApi(resumo: ResumoNovidades, itens: Novidade[]) {
  const chamadas: Chamada[] = [];
  const responder = (corpo: unknown, status = 200) =>
    new Response(JSON.stringify(corpo), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (entrada: string, init: RequestInit = {}) => {
      const url = new URL(entrada, 'http://localhost');
      const metodo = init.method ?? 'GET';
      chamadas.push({
        metodo,
        url,
        corpo: init.body ? JSON.parse(init.body as string) : undefined,
      });
      const caminho = url.pathname.replace(/^\/api/, '');
      if (caminho === '/auth/eu') return responder({ id: 1, nome: 'Ana', email: 'a@x.com' });
      if (caminho === '/novidades/resumo') return responder(resumo);
      if (caminho === '/novidades/vistas') return responder({ marcadas: 1 });
      if (caminho === '/novidades') {
        const perfil = Number(url.searchParams.get('perfil'));
        const filtrados = perfil
          ? itens.filter((n) => n.perfis.some((p) => p.id === perfil))
          : itens;
        return responder({
          itens: filtrados,
          total: filtrados.length,
          pagina: 1,
          porPagina: 20,
          totalPaginas: 1,
        });
      }
      if (caminho === '/editais')
        return responder({ itens: [], total: 0, pagina: 1, porPagina: 1, totalPaginas: 0 });
      return responder({ erro: 'nao_encontrado' }, 404);
    }),
  );
  return chamadas;
}

function abrir(caminho: string) {
  window.history.replaceState(null, '', caminho);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const RESUMO: ResumoNovidades = {
  naoVistas: 2,
  perfis: [
    { id: 7, nome: 'Limpeza', ativo: true, naoVistas: 1, total: 2 },
    { id: 8, nome: 'Frota', ativo: true, naoVistas: 1, total: 1 },
  ],
};

describe('novidades', () => {
  it('mostra o número de não vistas no menu e os editais com o selo "Novo"', async () => {
    simularApi(RESUMO, [
      novidade(),
      novidade({ id: 2, objeto: 'Pneus para frota', perfis: [{ id: 8, nome: 'Frota' }] }),
      novidade({ id: 3, objeto: 'Limpeza de vidros', novo: false }),
    ]);
    abrir('/novidades');

    expect(await screen.findByText('Aquisição de material de limpeza')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Novidades, 2 não vistas/ })).toBeInTheDocument();
    expect(screen.getAllByText('Novo')).toHaveLength(2);
    expect(screen.getByText('2 novas')).toBeInTheDocument();
    expect(screen.getAllByText('Perfil: Limpeza')).toHaveLength(2);
  });

  it('abrir um edital novo marca só ele como visto, sem tirá-lo do lugar', async () => {
    const chamadas = simularApi(RESUMO, [
      novidade(),
      novidade({ id: 2, objeto: 'Pneus para frota', perfis: [{ id: 8, nome: 'Frota' }] }),
    ]);
    abrir('/novidades');

    await userEvent.click(await screen.findByText('Aquisição de material de limpeza'));

    await waitFor(() =>
      expect(chamadas.find((c) => c.url.pathname === '/api/novidades/vistas')?.corpo).toEqual({
        editalId: 1,
      }),
    );
    const itens = screen.getAllByRole('listitem').filter((li) => li.dataset.novo !== undefined);
    expect(within(itens[0]!).getByText('Aquisição de material de limpeza')).toBeInTheDocument();
    await waitFor(() => expect(within(itens[0]!).queryByText('Novo')).not.toBeInTheDocument());
    expect(within(itens[1]!).getByText('Novo')).toBeInTheDocument();
  });

  it('filtra por perfil pela URL e marca as do perfil como vistas', async () => {
    const chamadas = simularApi(RESUMO, [
      novidade(),
      novidade({ id: 2, objeto: 'Pneus para frota', perfis: [{ id: 8, nome: 'Frota' }] }),
    ]);
    abrir('/novidades');

    await userEvent.click(await screen.findByRole('button', { name: /^Frota/ }));
    expect(window.location.search).toBe('?perfil=8');
    await waitFor(() =>
      expect(screen.queryByText('Aquisição de material de limpeza')).not.toBeInTheDocument(),
    );
    expect(screen.getByText('Pneus para frota')).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: 'Marcar as deste perfil como vistas' }),
    );
    await waitFor(() =>
      expect(chamadas.find((c) => c.url.pathname === '/api/novidades/vistas')?.corpo).toEqual({
        perfilId: 8,
      }),
    );
  });

  it('sem perfis, convida a criar o primeiro', async () => {
    simularApi({ naoVistas: 0, perfis: [] }, []);
    abrir('/novidades');

    expect(await screen.findByText('Você ainda não tem nenhum perfil.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Criar o primeiro perfil' })).toHaveAttribute(
      'href',
      '/perfis/novo',
    );
  });
});
