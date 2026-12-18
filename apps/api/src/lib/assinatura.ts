import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Tokens assinados com HMAC-SHA256: "<id>.<assinatura>". Quem não conhece o segredo
 * não consegue fabricar a assinatura de outro id, então o token prova que fomos nós
 * que o geramos (sem precisar guardar nada no banco).
 *
 * O "proposito" entra na assinatura: um token de descadastro nunca serve para outra coisa.
 */
function assinar(segredo: string, proposito: string, id: number) {
  return createHmac('sha256', segredo).update(`${proposito}:${id}`).digest('base64url');
}

export function gerarToken(segredo: string, proposito: string, id: number) {
  return `${id}.${assinar(segredo, proposito, id)}`;
}

/** Devolve o id se o token for válido; null se não. */
export function verificarToken(segredo: string, proposito: string, token: string): number | null {
  const [idTexto, assinatura] = token.split('.');
  const id = Number(idTexto);
  if (!Number.isSafeInteger(id) || id <= 0 || !assinatura) return null;
  const esperada = Buffer.from(assinar(segredo, proposito, id));
  const recebida = Buffer.from(assinatura);
  // timingSafeEqual: compara em tempo constante, para o tempo de resposta não revelar
  // quantos caracteres do começo estavam certos.
  return esperada.length === recebida.length && timingSafeEqual(esperada, recebida) ? id : null;
}
