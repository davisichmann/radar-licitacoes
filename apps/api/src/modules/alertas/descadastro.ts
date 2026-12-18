import { gerarToken, verificarToken } from '../../lib/assinatura.js';

const PROPOSITO = 'descadastrar-alertas';

export const tokenDeDescadastro = (segredo: string, usuarioId: number) =>
  gerarToken(segredo, PROPOSITO, usuarioId);

export const usuarioDoToken = (segredo: string, token: string) =>
  verificarToken(segredo, PROPOSITO, token);

/** Links do e-mail: a página do site (pede confirmação) e o endereço da API (um clique). */
export function linksDeDescadastro(appUrl: string, segredo: string, usuarioId: number) {
  const t = encodeURIComponent(tokenDeDescadastro(segredo, usuarioId));
  return {
    pagina: `${appUrl}/descadastrar?t=${t}`,
    umClique: `${appUrl}/api/alertas/descadastrar?t=${t}`,
  };
}
