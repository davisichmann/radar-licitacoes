// Cliente HTTP único do front. Toda chamada à API passa por aqui, então o tratamento
// de erro (e, no futuro, coisas como "sessão expirou -> volta para o login") fica num lugar só.

export class ErroApi extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly codigo?: string,
    readonly campos: Record<string, string> = {},
  ) {
    super(message);
  }
}

interface CorpoDeErro {
  erro?: string;
  mensagem?: string;
  detalhes?: Array<{ campo: string; mensagem: string }>;
}

export async function requisitar<T>(
  caminho: string,
  opcoes: {
    metodo?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    corpo?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const res = await fetch(`/api${caminho}`, {
    method: opcoes.metodo ?? 'GET',
    signal: opcoes.signal,
    // O cookie de sessão vai junto automaticamente: a API está na mesma origem (proxy do Vite).
    headers: {
      accept: 'application/json',
      ...(opcoes.corpo !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    body: opcoes.corpo !== undefined ? JSON.stringify(opcoes.corpo) : undefined,
  });

  if (res.status === 204) return undefined as T;
  if (!res.ok) {
    const corpo = (await res.json().catch(() => null)) as CorpoDeErro | null;
    // Erros de validação viram um mapa campo -> mensagem, para mostrar ao lado de cada campo.
    const campos = Object.fromEntries(
      (corpo?.detalhes ?? []).map((d) => [d.campo.split('.')[0], d.mensagem]),
    );
    const detalhe = corpo?.detalhes?.map((d) => `${d.campo}: ${d.mensagem}`).join('; ');
    throw new ErroApi(
      corpo?.mensagem || detalhe || `Erro ${res.status}`,
      res.status,
      corpo?.erro,
      campos,
    );
  }
  return res.json() as Promise<T>;
}
