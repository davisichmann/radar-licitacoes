// Cliente HTTP da API de consulta do PNCP.
// Responsabilidades: montar as URLs, paginar, respeitar o limite de requisições
// e tentar de novo quando a falha é temporária. Não sabe nada de banco de dados.

export class PncpErro extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'PncpErro';
  }
}

export interface PaginaPncp {
  numeroPagina: number;
  totalPaginas: number;
  totalRegistros: number;
  /** Itens crus, como vieram da API. A validação acontece no coletor. */
  itens: unknown[];
}

export interface ConsultaPublicacoes {
  dataInicial: string; // 'AAAA-MM-DD'
  dataFinal: string; // 'AAAA-MM-DD'
  modalidade: number;
}

export interface PncpClientOpcoes {
  baseUrl: string;
  tamanhoPagina?: number;
  /** Espera mínima entre duas requisições: a API bloqueia rajadas (HTTP 429). */
  intervaloMinimoMs?: number;
  maxTentativas?: number;
  timeoutMs?: number;
  // Dependências injetáveis: nos testes trocamos por versões falsas,
  // sem rede de verdade e sem esperar segundos reais.
  fetchFn?: typeof fetch;
  esperar?: (ms: number) => Promise<void>;
  agora?: () => number;
}

const esperarDeVerdade = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Status que indicam problema temporário: vale a pena tentar de novo.
const STATUS_TEMPORARIOS = new Set([429, 500, 502, 503, 504]);

export class PncpClient {
  private readonly baseUrl: string;
  private readonly tamanhoPagina: number;
  private readonly intervaloMinimoMs: number;
  private readonly maxTentativas: number;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly esperar: (ms: number) => Promise<void>;
  private readonly agora: () => number;
  private ultimaRequisicaoEm = 0;

  constructor(opcoes: PncpClientOpcoes) {
    this.baseUrl = opcoes.baseUrl.replace(/\/$/, '');
    this.tamanhoPagina = opcoes.tamanhoPagina ?? 50; // 100 devolve HTTP 400
    this.intervaloMinimoMs = opcoes.intervaloMinimoMs ?? 1_000;
    this.maxTentativas = opcoes.maxTentativas ?? 5;
    this.timeoutMs = opcoes.timeoutMs ?? 30_000;
    this.fetchFn = opcoes.fetchFn ?? fetch;
    this.esperar = opcoes.esperar ?? esperarDeVerdade;
    this.agora = opcoes.agora ?? Date.now;
  }

  /**
   * Percorre todas as páginas de contratações publicadas no período.
   * É um gerador assíncrono: entrega uma página por vez, então quem consome
   * pode gravar no banco página a página, sem juntar milhares de itens na memória.
   */
  async *contratacoesPublicadas(consulta: ConsultaPublicacoes): AsyncGenerator<PaginaPncp> {
    for (let pagina = 1; ; pagina++) {
      const url = new URL(`${this.baseUrl}/v1/contratacoes/publicacao`);
      url.searchParams.set('dataInicial', paraFormatoPncp(consulta.dataInicial));
      url.searchParams.set('dataFinal', paraFormatoPncp(consulta.dataFinal));
      url.searchParams.set('codigoModalidadeContratacao', String(consulta.modalidade));
      url.searchParams.set('pagina', String(pagina));
      url.searchParams.set('tamanhoPagina', String(this.tamanhoPagina));

      const corpo = await this.buscarJson(url);
      if (corpo === null) return; // 204: não há (mais) resultados

      const resultado = lerPagina(corpo);
      yield resultado;
      if (pagina >= resultado.totalPaginas) return;
    }
  }

  /** GET com limite de ritmo e novas tentativas. Devolve null quando a resposta é 204. */
  private async buscarJson(url: URL): Promise<unknown> {
    for (let tentativa = 1; ; tentativa++) {
      await this.respeitarIntervalo();

      let resposta: Response;
      try {
        resposta = await this.fetchFn(url, {
          headers: { accept: 'application/json' },
          signal: AbortSignal.timeout(this.timeoutMs),
        });
      } catch (erro) {
        // Erro de rede ou timeout: também é temporário.
        if (tentativa >= this.maxTentativas) {
          throw new PncpErro(
            `Falha de rede após ${tentativa} tentativas em ${url}: ${String(erro)}`,
          );
        }
        await this.esperar(this.tempoDeEspera(tentativa, false));
        continue;
      }

      if (resposta.status === 204) return null;
      if (resposta.ok) return resposta.json();

      if (STATUS_TEMPORARIOS.has(resposta.status) && tentativa < this.maxTentativas) {
        await this.esperar(this.tempoDeEspera(tentativa, resposta.status === 429));
        continue;
      }

      // 400, 404 etc. não melhoram tentando de novo: provavelmente o erro é nosso.
      const texto = await resposta.text().catch(() => '');
      throw new PncpErro(
        `PNCP respondeu ${resposta.status} em ${url} (tentativa ${tentativa}): ${texto.slice(0, 300)}`,
        resposta.status,
      );
    }
  }

  private async respeitarIntervalo() {
    const decorrido = this.agora() - this.ultimaRequisicaoEm;
    if (decorrido < this.intervaloMinimoMs) await this.esperar(this.intervaloMinimoMs - decorrido);
    this.ultimaRequisicaoEm = this.agora();
  }

  /**
   * Backoff exponencial: cada nova tentativa espera o dobro da anterior.
   * Para 429 (limite de requisições) começamos mais alto, porque a API precisa "esfriar".
   * Tentativa 1 -> 2s (ou 15s no 429), 2 -> 4s (30s), 3 -> 8s (60s), ...
   */
  private tempoDeEspera(tentativa: number, limiteAtingido: boolean) {
    const base = limiteAtingido ? 15_000 : 2_000;
    return base * 2 ** (tentativa - 1);
  }
}

/** '2026-12-14' -> '20261214' */
function paraFormatoPncp(data: string) {
  return data.replaceAll('-', '');
}

function lerPagina(corpo: unknown): PaginaPncp {
  const c = corpo as Partial<{
    data: unknown[];
    numeroPagina: number;
    totalPaginas: number;
    totalRegistros: number;
  }>;
  if (!Array.isArray(c?.data) || typeof c.totalPaginas !== 'number') {
    throw new PncpErro('Resposta do PNCP em formato inesperado (sem "data" ou "totalPaginas")');
  }
  return {
    numeroPagina: c.numeroPagina ?? 1,
    totalPaginas: c.totalPaginas,
    totalRegistros: c.totalRegistros ?? c.data.length,
    itens: c.data,
  };
}
