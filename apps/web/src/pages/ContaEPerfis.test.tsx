import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Perfil } from '../api/perfis';
import { App } from '../App';
import { destinoSeguro } from './Entrar';

const USUARIO = { id: 1, nome: 'Ana Souza', email: 'ana@exemplo.com' };

const CNAE_INFORMATICA = {
  codigo: '4751201',
  codigoFormatado: '4751-2/01',
  descricao: 'Comércio varejista especializado de equipamentos e suprimentos de informática',
  sugestoes: ['equipamentos de informática', 'notebooks, impressoras'],
};

function perfil(dados: Partial<Perfil> = {}): Perfil {
  return {
    id: 7,
    nome: 'Informática no Sul',
    palavrasChave: ['notebooks'],
    cnaes: [],
    ufs: ['PR', 'SC'],
    modalidades: [],
    valorMinimo: null,
    valorMaximo: 200000,
    alertaEmail: true,
    alertaWhatsapp: false,
    ativo: true,
    criadoEm: '2026-12-17T10:00:00Z',
    atualizadoEm: '2026-12-17T10:00:00Z',
    ...dados,
  };
}

interface Chamada {
  metodo: string;
  caminho: string;
  corpo: unknown;
}

/**
 * API falsa em memória: guarda quem está logado e os perfis, e responde como a de verdade.
 * Assim o teste exercita o fluxo inteiro (tela -> hook -> cliente HTTP) sem servidor.
 */
function simularApi(inicial: { logado?: boolean; perfis?: Perfil[] } = {}) {
  const estado = { logado: inicial.logado ?? false, perfis: inicial.perfis ?? [] };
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
      const corpo = init.body ? JSON.parse(init.body as string) : undefined;
      chamadas.push({ metodo, caminho, corpo });

      if (caminho === '/auth/eu')
        return estado.logado
          ? responder(200, USUARIO)
          : responder(401, { erro: 'nao_autenticado' });
      if (caminho === '/auth/login') {
        if (corpo.senha !== 'senha-certa')
          return responder(401, {
            erro: 'credenciais_invalidas',
            mensagem: 'E-mail ou senha incorretos.',
          });
        estado.logado = true;
        return responder(200, USUARIO);
      }
      if (caminho === '/auth/cadastro')
        return responder(400, {
          erro: 'validacao',
          mensagem: 'Dados inválidos',
          detalhes: [{ campo: 'senha', mensagem: 'A senha precisa ter pelo menos 8 caracteres' }],
        });
      if (caminho === '/auth/logout') {
        estado.logado = false;
        return responder(204);
      }
      if (caminho === '/alertas/descadastrar')
        return responder(200, { descadastrado: true, perfisAfetados: 2 });
      if (caminho === '/editais')
        return responder(200, { itens: [], total: 0, pagina: 1, porPagina: 1, totalPaginas: 1 });
      if (caminho === '/cnaes') return responder(200, { itens: [CNAE_INFORMATICA] });
      if (caminho === '/perfis/previa')
        return responder(200, { itens: [], total: 42, pagina: 1, porPagina: 5, totalPaginas: 9 });
      if (caminho === '/perfis' && metodo === 'GET')
        return responder(200, { itens: estado.perfis });
      if (caminho === '/perfis' && metodo === 'POST') {
        const novo = perfil({ ...corpo, id: 99, cnaes: [CNAE_INFORMATICA] });
        estado.perfis = [...estado.perfis, novo];
        return responder(201, novo);
      }
      const id = Number(caminho.split('/')[2]);
      if (metodo === 'DELETE') {
        estado.perfis = estado.perfis.filter((p) => p.id !== id);
        return responder(204);
      }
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

beforeEach(() => vi.spyOn(window, 'confirm').mockReturnValue(true));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('conta', () => {
  it('manda para o login quem tenta abrir os perfis sem estar logado, e volta depois de entrar', async () => {
    simularApi({ perfis: [perfil()] });
    abrir('/perfis');

    expect(await screen.findByRole('heading', { name: /Entrar/ })).toBeInTheDocument();
    expect(window.location.search).toBe('?voltar=%2Fperfis');

    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-errada');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.');

    await userEvent.clear(screen.getByLabelText('Senha'));
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-certa');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('heading', { name: 'Informática no Sul' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/perfis');
    expect(screen.getByText('Ana Souza')).toBeInTheDocument();
  });

  it('mostra o erro de validação ao lado do campo ao criar conta', async () => {
    simularApi();
    abrir('/criar-conta');

    await userEvent.type(await screen.findByLabelText('Seu nome'), 'Ana');
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await userEvent.type(screen.getByLabelText('Senha'), '123');
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(
      await screen.findByText('A senha precisa ter pelo menos 8 caracteres'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Senha')).toHaveAttribute('aria-invalid', 'true');
  });

  it('sai da conta e volta a mostrar o link de entrar', async () => {
    simularApi({ logado: true });
    abrir('/');

    await userEvent.click(await screen.findByRole('button', { name: 'Sair' }));

    expect(await screen.findByRole('link', { name: 'Entrar' })).toBeInTheDocument();
    expect(screen.queryByText('Ana Souza')).not.toBeInTheDocument();
  });

  it('não redireciona para outro site depois do login', () => {
    expect(destinoSeguro('/perfis/3')).toBe('/perfis/3');
    expect(destinoSeguro('//site-malicioso.com')).toBe('/perfis');
    expect(destinoSeguro('https://site-malicioso.com')).toBe('/perfis');
    expect(destinoSeguro(null)).toBe('/perfis');
  });
});

describe('perfis', () => {
  it('mostra o convite para criar o primeiro perfil quando não há nenhum', async () => {
    simularApi({ logado: true });
    abrir('/perfis');

    expect(await screen.findByText('Você ainda não tem nenhum perfil.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Criar o primeiro perfil' })).toHaveAttribute(
      'href',
      '/perfis/novo',
    );
  });

  it('cria um perfil a partir do CNAE, usando as sugestões de palavras, com prévia ao vivo', async () => {
    const chamadas = simularApi({ logado: true });
    abrir('/perfis/novo');

    await userEvent.type(await screen.findByLabelText('Nome'), 'Informática');

    // Busca o CNAE e escolhe com o teclado.
    await userEvent.type(screen.getByRole('combobox'), 'informática');
    const opcao = await screen.findByRole('option', { name: /4751-2\/01/ });
    expect(opcao).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{Enter}');

    // A sugestão "notebooks, impressoras" vira duas palavras-chave.
    await userEvent.click(screen.getByRole('button', { name: '+ notebooks, impressoras' }));
    expect(screen.getByRole('button', { name: 'Remover notebooks' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remover impressoras' })).toBeInTheDocument();

    // Palavra digitada à mão.
    await userEvent.type(screen.getByLabelText('Palavras-chave'), 'toner{Enter}');

    await userEvent.click(screen.getByRole('button', { name: 'SC' }));
    await userEvent.type(screen.getByLabelText('Valor máximo'), '150000');
    expect(screen.getByLabelText('Valor máximo')).toHaveValue('150.000');

    // A prévia pergunta à API com os mesmos dados do formulário.
    const previa = within(screen.getByRole('complementary', { name: 'Prévia do perfil' }));
    expect(await previa.findByText('42')).toBeInTheDocument();
    await waitFor(() =>
      expect(chamadas.filter((c) => c.caminho === '/perfis/previa').at(-1)?.corpo).toMatchObject({
        palavrasChave: ['notebooks', 'impressoras', 'toner'],
        cnaes: ['4751201'],
        ufs: ['SC'],
        valorMaximo: 150000,
      }),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Criar perfil' }));

    expect(await screen.findByRole('heading', { name: 'Meus perfis' })).toBeInTheDocument();
    expect(chamadas.find((c) => c.caminho === '/perfis' && c.metodo === 'POST')?.corpo).toEqual({
      nome: 'Informática',
      palavrasChave: ['notebooks', 'impressoras', 'toner'],
      cnaes: ['4751201'],
      ufs: ['SC'],
      modalidades: [],
      valorMinimo: null,
      valorMaximo: 150000,
      alertaEmail: true,
      alertaWhatsapp: false,
      ativo: true,
    });
  });

  it('exclui um perfil depois de confirmar', async () => {
    const chamadas = simularApi({ logado: true, perfis: [perfil()] });
    abrir('/perfis');

    await userEvent.click(await screen.findByRole('button', { name: 'Excluir' }));

    expect(window.confirm).toHaveBeenCalled();
    expect(await screen.findByText('Você ainda não tem nenhum perfil.')).toBeInTheDocument();
    expect(chamadas.some((c) => c.metodo === 'DELETE' && c.caminho === '/perfis/7')).toBe(true);
  });

  it('abre a edição com os dados do perfil salvo', async () => {
    simularApi({ logado: true, perfis: [perfil()] });
    abrir('/perfis/7');

    expect(await screen.findByLabelText('Nome')).toHaveValue('Informática no Sul');
    expect(screen.getByRole('button', { name: 'PR' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Valor máximo')).toHaveValue('200.000');
    expect(screen.getByRole('button', { name: 'Salvar alterações' })).toBeInTheDocument();
  });
});

describe('descadastro pelo link do e-mail', () => {
  it('só descadastra depois do clique de confirmação', async () => {
    const chamadas = simularApi();
    abrir('/descadastrar?t=7.assinatura');

    await screen.findByRole('heading', { name: /Parar os alertas por e-mail/ });
    expect(chamadas.some((c) => c.caminho === '/alertas/descadastrar')).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: 'Parar os alertas' }));

    expect(await screen.findByRole('heading', { name: /sem mais e-mails/ })).toBeInTheDocument();
    const chamada = chamadas.find((c) => c.caminho === '/alertas/descadastrar');
    expect(chamada?.metodo).toBe('POST');
  });

  it('avisa quando o link está quebrado', async () => {
    simularApi();
    abrir('/descadastrar');

    expect(await screen.findByRole('alert')).toHaveTextContent('Link de descadastro inválido.');
    expect(screen.getByRole('button', { name: 'Parar os alertas' })).toBeDisabled();
  });
});
