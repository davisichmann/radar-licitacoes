import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EditalResumo } from '../api/editais';
import type { EditalSalvo } from '../api/salvos';
import { App } from '../App';

const emDias = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString();

function edital(dados: Partial<EditalResumo> = {}): EditalResumo {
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
    dataEncerramentoProposta: emDias(10),
    linkPncp: 'https://pncp.gov.br/app/editais/01612441000107/2026/181',
    ...dados,
  };
}

const salvo = (dados: Partial<EditalSalvo> = {}): EditalSalvo => ({
  ...edital(dados),
  salvoEm: emDias(-1),
  recebendoPropostas: true,
  ...dados,
});

interface Chamada {
  metodo: string;
  caminho: string;
}

/** API falsa que guarda os salvos em memória, como a de verdade. */
function simularApi(opcoes: { logado?: boolean; salvos?: EditalSalvo[]; recusarSalvar?: boolean }) {
  let salvos = opcoes.salvos ?? [];
  const chamadas: Chamada[] = [];
  const responder = (status: number, corpo?: unknown) =>
    new Response(status === 204 ? null : JSON.stringify(corpo), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (entrada: string, init: RequestInit = {}) => {
      const url = new URL(entrada, 'http://localhost');
      const metodo = init.method ?? 'GET';
      const caminho = url.pathname.replace(/^\/api/, '');
      chamadas.push({ metodo, caminho });
      if (caminho === '/auth/eu')
        return opcoes.logado === false
          ? responder(401, { erro: 'nao_autenticado' })
          : responder(200, { id: 1, nome: 'Ana', email: 'a@x.com' });
      if (caminho === '/novidades/resumo') return responder(200, { naoVistas: 0, perfis: [] });
      if (caminho === '/salvos') return responder(200, { itens: salvos });
      if (caminho === '/salvos/encerrados') {
        const antes = salvos.length;
        salvos = salvos.filter((s) => s.recebendoPropostas);
        return responder(200, { removidos: antes - salvos.length });
      }
      if (caminho.startsWith('/salvos/')) {
        const id = Number(caminho.split('/')[2]);
        if (metodo === 'PUT') {
          if (opcoes.recusarSalvar)
            return responder(422, {
              erro: 'limite_de_salvos',
              mensagem: 'Você já acompanha 300 editais.',
            });
          salvos = [...salvos, salvo({ id })];
        } else salvos = salvos.filter((s) => s.id !== id);
        return responder(204);
      }
      if (caminho === '/editais/1')
        return responder(200, {
          ...edital(),
          informacaoComplementar: null,
          unidade: null,
          linkSistemaOrigem: null,
          dataAtualizacaoPncp: emDias(-1),
        });
      if (caminho === '/editais')
        return responder(200, {
          itens: [edital()],
          total: 1,
          pagina: 1,
          porPagina: 20,
          totalPaginas: 1,
        });
      return responder(404, { erro: 'nao_encontrado' });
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

/** O botão da gaveta (a aba do menu também se chama "Acompanhando", mas não tem aria-pressed). */
const botaoAcompanhar = () =>
  screen.getAllByRole('button', { hidden: true }).find((b) => b.hasAttribute('aria-pressed'))!;

describe('acompanhar editais', () => {
  it('agrupa os salvos pelo prazo, separa os encerrados e avisa no menu o que encerra até amanhã', async () => {
    simularApi({
      salvos: [
        salvo({ id: 1, objeto: 'Encerra hoje', dataEncerramentoProposta: emDias(0) }),
        salvo({ id: 2, objeto: 'Daqui a dez dias', dataEncerramentoProposta: emDias(10) }),
        salvo({
          id: 3,
          objeto: 'Já fechou',
          dataEncerramentoProposta: emDias(-2),
          recebendoPropostas: false,
        }),
      ],
    });
    abrir('/acompanhando');

    const hoje = await screen.findByRole('region', { name: /Encerram hoje/ });
    expect(within(hoje).getByText('Encerra hoje')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Até 15 dias/ })).toHaveTextContent(
      'Daqui a dez dias',
    );
    expect(screen.getByRole('region', { name: /Não recebem mais propostas/ })).toHaveTextContent(
      'Já fechou',
    );
    expect(screen.getByText('2 recebendo propostas')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Acompanhando, 1 encerra até amanhã/ }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('★ Acompanhando')).toHaveLength(3);
  });

  it('"remover todos" tira os encerrados', async () => {
    const chamadas = simularApi({
      salvos: [
        salvo({ id: 2, objeto: 'Ainda aberto' }),
        salvo({ id: 3, objeto: 'Já fechou', recebendoPropostas: false }),
      ],
    });
    abrir('/acompanhando');

    await userEvent.click(await screen.findByRole('button', { name: 'Remover todos' }));

    await waitFor(() => expect(screen.queryByText('Já fechou')).not.toBeInTheDocument());
    expect(screen.getByText('Ainda aberto')).toBeInTheDocument();
    expect(chamadas).toContainEqual({ metodo: 'DELETE', caminho: '/salvos/encerrados' });
  });

  it('na gaveta do edital, "Acompanhar" salva na hora e marca o item da busca', async () => {
    const chamadas = simularApi({});
    abrir('/');

    await userEvent.click(await screen.findByText('Aquisição de material de limpeza'));
    await screen.findByText('Ver edital no PNCP ↗');
    expect(botaoAcompanhar()).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(botaoAcompanhar());

    expect(botaoAcompanhar()).toHaveAttribute('aria-pressed', 'true');
    expect(botaoAcompanhar()).toHaveTextContent('Acompanhando');
    expect(chamadas).toContainEqual({ metodo: 'PUT', caminho: '/salvos/1' });
    expect(await screen.findByText('★ Acompanhando')).toBeInTheDocument();

    await userEvent.click(botaoAcompanhar());
    await waitFor(() => expect(botaoAcompanhar()).toHaveAttribute('aria-pressed', 'false'));
    expect(chamadas).toContainEqual({ metodo: 'DELETE', caminho: '/salvos/1' });
  });

  it('se a API recusar, o botão volta ao que era e mostra o motivo', async () => {
    simularApi({ recusarSalvar: true });
    abrir('/');

    await userEvent.click(await screen.findByText('Aquisição de material de limpeza'));
    await screen.findByText('Ver edital no PNCP ↗');
    await userEvent.click(botaoAcompanhar());

    expect(await screen.findByText('Você já acompanha 300 editais.')).toBeInTheDocument();
    expect(botaoAcompanhar()).toHaveAttribute('aria-pressed', 'false');
  });

  it('sem login, a gaveta convida a entrar e volta para o mesmo edital', async () => {
    simularApi({ logado: false });
    abrir('/');

    await userEvent.click(await screen.findByText('Aquisição de material de limpeza'));

    await userEvent.click(await screen.findByText('☆ Entre para acompanhar'));

    expect(await screen.findByRole('heading', { name: /Entrar/ })).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get('voltar')).toBe('/?edital=1');
  });
});
