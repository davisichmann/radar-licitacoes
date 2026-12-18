import { describe, expect, it, vi } from 'vitest';
import { PncpClient, PncpErro } from './pncp-client.js';

const consulta = { dataInicial: '2026-12-14', dataFinal: '2026-12-14', modalidade: 6 };

function pagina(
  numeroPagina: number,
  totalPaginas: number,
  itens: unknown[] = [{ id: numeroPagina }],
) {
  return Response.json({ data: itens, numeroPagina, totalPaginas, totalRegistros: totalPaginas });
}

/** Cria um cliente com fetch falso que devolve as respostas na ordem dada. */
function criar(...respostas: Array<Response | Error>) {
  const fetchFn = vi.fn<typeof fetch>();
  for (const r of respostas) {
    if (r instanceof Error) fetchFn.mockRejectedValueOnce(r);
    else fetchFn.mockResolvedValueOnce(r);
  }
  const esperas: number[] = [];
  const client = new PncpClient({
    baseUrl: 'https://pncp.exemplo/api/consulta',
    fetchFn,
    esperar: async (ms) => {
      esperas.push(ms);
    },
    intervaloMinimoMs: 0,
  });
  return { client, fetchFn, esperas };
}

async function todasAsPaginas(client: PncpClient) {
  const paginas = [];
  for await (const p of client.contratacoesPublicadas(consulta)) paginas.push(p);
  return paginas;
}

describe('PncpClient', () => {
  it('monta a URL no formato do PNCP e percorre todas as páginas', async () => {
    const { client, fetchFn } = criar(pagina(1, 2), pagina(2, 2));

    const paginas = await todasAsPaginas(client);

    expect(paginas.map((p) => p.numeroPagina)).toEqual([1, 2]);
    const url = new URL(String(fetchFn.mock.calls[0]![0]));
    expect(url.pathname).toBe('/api/consulta/v1/contratacoes/publicacao');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      dataInicial: '20261214',
      dataFinal: '20261214',
      codigoModalidadeContratacao: '6',
      pagina: '1',
      tamanhoPagina: '50',
    });
  });

  it('trata 204 como "sem resultados"', async () => {
    const { client } = criar(new Response(null, { status: 204 }));
    expect(await todasAsPaginas(client)).toEqual([]);
  });

  it('tenta de novo após 429, esperando mais do que após um erro comum', async () => {
    const { client, esperas } = criar(
      new Response('', { status: 429 }),
      new Response('', { status: 500 }),
      pagina(1, 1),
    );

    const paginas = await todasAsPaginas(client);

    expect(paginas).toHaveLength(1);
    expect(esperas).toEqual([15_000, 4_000]); // 429 na 1ª tentativa, 500 na 2ª (backoff dobrou)
  });

  it('tenta de novo após falha de rede', async () => {
    const { client } = criar(new TypeError('fetch failed'), pagina(1, 1));
    expect(await todasAsPaginas(client)).toHaveLength(1);
  });

  it('desiste depois do número máximo de tentativas', async () => {
    const { client, fetchFn } = criar(
      ...Array.from({ length: 5 }, () => new Response('fora do ar', { status: 503 })),
    );
    await expect(todasAsPaginas(client)).rejects.toThrow(PncpErro);
    expect(fetchFn).toHaveBeenCalledTimes(5);
  });

  it('não tenta de novo em erro 400 (o problema é a nossa requisição)', async () => {
    const { client, fetchFn } = criar(new Response('tamanhoPagina inválido', { status: 400 }));
    await expect(todasAsPaginas(client)).rejects.toThrow(/400/);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('espera o intervalo mínimo entre requisições', async () => {
    let relogio = 0;
    const esperas: number[] = [];
    const client = new PncpClient({
      baseUrl: 'https://pncp.exemplo/api/consulta',
      fetchFn: vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(pagina(1, 2))
        .mockResolvedValueOnce(pagina(2, 2)),
      intervaloMinimoMs: 1_000,
      agora: () => relogio,
      esperar: async (ms) => {
        esperas.push(ms);
        relogio += ms;
      },
    });
    relogio = 5_000;

    await todasAsPaginas(client);

    expect(esperas).toEqual([1_000]); // a 1ª sai na hora; a 2ª espera 1s
  });
});
