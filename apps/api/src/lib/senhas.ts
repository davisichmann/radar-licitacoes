import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

// scrypt é um algoritmo de hash de senha "caro de propósito": usa bastante CPU e
// memória, então testar milhões de senhas vazadas fica inviável. Vem no Node, sem
// dependência nativa para compilar.
const PARAMETROS = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 } as const;
const TAMANHO_CHAVE = 64;

function derivar(senha: string, sal: Buffer, opcoes: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(senha.normalize('NFKC'), sal, TAMANHO_CHAVE, opcoes, (erro, chave) =>
      erro ? reject(erro) : resolve(chave),
    ),
  );
}

/**
 * Formato guardado: scrypt$N$r$p$sal$hash (sal e hash em base64).
 * Os parâmetros vão junto para que, se um dia aumentarmos o custo,
 * as senhas antigas continuem verificáveis.
 */
export async function gerarHashDeSenha(senha: string): Promise<string> {
  const sal = randomBytes(16); // sal aleatório: senhas iguais geram hashes diferentes
  const hash = await derivar(senha, sal, PARAMETROS);
  const { N, r, p } = PARAMETROS;
  return ['scrypt', N, r, p, sal.toString('base64'), hash.toString('base64')].join('$');
}

export async function verificarSenha(senha: string, guardado: string): Promise<boolean> {
  const [algoritmo, N, r, p, salB64, hashB64] = guardado.split('$');
  if (algoritmo !== 'scrypt' || !salB64 || !hashB64) return false;
  const esperado = Buffer.from(hashB64, 'base64');
  const calculado = await derivar(senha, Buffer.from(salB64, 'base64'), {
    N: Number(N),
    r: Number(r),
    p: Number(p),
    maxmem: PARAMETROS.maxmem,
  });
  // Comparação em tempo constante: não revela "quantos bytes acertou" pelo tempo de resposta.
  return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
}

/** Hash de uma senha qualquer, para gastar o mesmo tempo quando o e-mail não existe. */
export const HASH_FICTICIO = gerarHashDeSenha(randomBytes(16).toString('hex'));
