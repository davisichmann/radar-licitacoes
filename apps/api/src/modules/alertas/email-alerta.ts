import type { EditalResumo } from '../editais/busca/busca-repository.js';
import type { FiltrosBusca } from '../editais/busca/busca-schema.js';
import type { Email } from './email.js';

/** Por perfil, o e-mail mostra os editais com prazo mais próximo; o resto fica no link "ver todos". */
export const MAX_EDITAIS_POR_PERFIL = 10;

const FUSO = 'America/Sao_Paulo';
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dataHora = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO,
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});
const dataPorExtenso = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, dateStyle: 'long' });

export interface PerfilDoEmail {
  nome: string;
  editais: EditalResumo[];
  /** Link para a busca do site já com os filtros do perfil. */
  linkBusca: string;
}

export interface DadosDoEmail {
  usuario: { nome: string; email: string };
  perfis: PerfilDoEmail[];
  appUrl: string;
  /** Links de descadastro (página do site e endereço de um clique da API). */
  descadastro: { pagina: string; umClique: string };
  agora?: Date;
}

/**
 * Todo texto vindo do banco passa por aqui antes de entrar no HTML. Sem isso, um objeto
 * de edital com "<script>" ou "<a href=...>" viraria HTML de verdade no e-mail.
 */
export function escapar(texto: string) {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Objetos vêm do PNCP muitas vezes em CAIXA ALTA: deixamos legíveis (mesma regra do site). */
export function suavizarCaixaAlta(texto: string) {
  const letras = texto.replace(/[^A-Za-zÀ-ÿ]/g, '');
  const maiusculas = letras.replace(/[^A-ZÀ-Þ]/g, '').length;
  if (letras.length < 12 || maiusculas / letras.length < 0.8) return texto;
  const minusculo = texto.toLocaleLowerCase('pt-BR');
  return minusculo.charAt(0).toLocaleUpperCase('pt-BR') + minusculo.slice(1);
}

/**
 * Alguns objetos têm 600+ caracteres. No site o CSS corta; em e-mail não dá para confiar
 * em CSS, então cortamos no texto, sem partir palavra no meio.
 */
export function resumir(texto: string, limite = 220) {
  if (texto.length <= limite) return texto;
  const corte = texto.slice(0, limite);
  const ultimoEspaco = corte.lastIndexOf(' ');
  return `${(ultimoEspaco > limite * 0.6 ? corte.slice(0, ultimoEspaco) : corte).replace(/[\s,;:.-]+$/, '')}…`;
}

const objeto = (e: EditalResumo) => resumir(suavizarCaixaAlta(e.objeto));

/** Mesmos parâmetros que a tela de busca lê da URL (apps/web useEstadoNaUrl). */
export function linkDaBusca(appUrl: string, f: Omit<FiltrosBusca, 'pagina' | 'porPagina'>) {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.uf?.length) p.set('uf', f.uf.join(','));
  if (f.modalidade?.length) p.set('modalidade', f.modalidade.join(','));
  if (f.valorMin !== undefined) p.set('valorMin', String(f.valorMin));
  if (f.valorMax !== undefined) p.set('valorMax', String(f.valorMax));
  p.set('ordenar', 'prazo');
  return `${appUrl}/?${p.toString()}`;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function assuntoDoEmail(perfis: PerfilDoEmail[]) {
  const total = perfis.reduce((soma, p) => soma + p.editais.length, 0);
  const editais = plural(total, 'edital novo', 'editais novos');
  return perfis.length === 1
    ? `${editais} para "${perfis[0]!.nome}"`
    : `${editais} nos seus perfis`;
}

function valor(e: EditalResumo) {
  return e.valorEstimado === null ? 'valor sigiloso' : moeda.format(e.valorEstimado);
}

function prazo(e: EditalResumo) {
  return e.dataEncerramentoProposta
    ? `até ${dataHora.format(new Date(e.dataEncerramentoProposta))}`
    : '';
}

const local = (e: EditalResumo) => [e.municipio, e.uf].filter(Boolean).join(' · ');

// ---- HTML ----
// Clientes de e-mail (Gmail, Outlook) ignoram <style> externo e boa parte do CSS moderno:
// por isso tabelas e estilos inline. Fontes da web também não carregam: Georgia faz o papel
// da serifa do site.

const COR = {
  papel: '#f3efe6',
  claro: '#faf8f3',
  tinta: '#1c1b18',
  tinta2: '#45423b',
  tinta3: '#77726a',
  regua: '#cec5b2',
  sinal: '#c4321a',
};
const SERIFA = "Georgia, 'Times New Roman', serif";
const SANS = "'Segoe UI', Helvetica, Arial, sans-serif";

function htmlDoEdital(e: EditalResumo, appUrl: string) {
  const link = `${appUrl}/?edital=${e.id}`;
  return `
  <tr><td style="padding:14px 0;border-bottom:1px solid ${COR.regua}">
    <div style="font:600 12px/1.4 ${SANS};letter-spacing:.06em;text-transform:uppercase;color:${COR.sinal}">${escapar(prazo(e))}</div>
    <a href="${escapar(link)}" style="display:block;margin:4px 0;font:17px/1.35 ${SERIFA};color:${COR.tinta};text-decoration:none">${escapar(objeto(e))}</a>
    <div style="font:13px/1.5 ${SANS};color:${COR.tinta3}">${escapar(e.modalidade.nome)} · ${escapar(local(e))} · <strong style="color:${COR.tinta2}">${escapar(valor(e))}</strong></div>
    <div style="font:12px/1.5 ${SANS};color:${COR.tinta3}">${escapar(e.orgao.razaoSocial)}</div>
  </td></tr>`;
}

function htmlDoPerfil(p: PerfilDoEmail, appUrl: string) {
  const mostrados = p.editais.slice(0, MAX_EDITAIS_POR_PERFIL);
  const restantes = p.editais.length - mostrados.length;
  return `
  <tr><td style="padding:28px 0 4px">
    <div style="font:600 11px/1.4 ${SANS};letter-spacing:.14em;text-transform:uppercase;color:${COR.tinta3}">Perfil · ${escapar(plural(p.editais.length, 'edital novo', 'editais novos'))}</div>
    <div style="font:600 22px/1.25 ${SERIFA};color:${COR.tinta};padding:2px 0 6px;border-bottom:2px solid ${COR.tinta}">${escapar(p.nome)}</div>
  </td></tr>
  ${mostrados.map((e) => htmlDoEdital(e, appUrl)).join('')}
  <tr><td style="padding:12px 0 0;font:13px/1.5 ${SANS}">
    <a href="${escapar(p.linkBusca)}" style="color:${COR.tinta}">${restantes > 0 ? `Ver mais ${plural(restantes, 'edital', 'editais')} no Radar →` : 'Ver todos os editais abertos deste perfil →'}</a>
  </td></tr>`;
}

export function montarEmailDeAlerta(d: DadosDoEmail): Email {
  const agora = d.agora ?? new Date();
  const assunto = assuntoDoEmail(d.perfis);
  const primeiroNome = d.usuario.nome.split(' ')[0] ?? d.usuario.nome;

  const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapar(assunto)}</title></head>
<body style="margin:0;padding:0;background:${COR.papel}">
<div style="display:none;max-height:0;overflow:hidden">${escapar(assunto)}. Confira os prazos antes que acabem.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COR.papel}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:${COR.claro};border-top:4px solid ${COR.tinta}">
<tr><td style="padding:24px 28px 0">
  <div style="font:11px/1.4 ${SANS};letter-spacing:.12em;text-transform:uppercase;color:${COR.tinta3}">Edição de ${escapar(dataPorExtenso.format(agora))}</div>
  <div style="font:600 34px/1.1 ${SERIFA};letter-spacing:-.02em;color:${COR.tinta};padding:6px 0 12px;border-bottom:3px double ${COR.tinta}">Radar <em style="font-weight:400">de</em> Licitações</div>
  <p style="font:15px/1.55 ${SANS};color:${COR.tinta2};margin:16px 0 0">Olá, ${escapar(primeiroNome)}. Estes editais abertos casaram com seus perfis desde o último aviso:</p>
</td></tr>
<tr><td style="padding:0 28px 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
  ${d.perfis.map((p) => htmlDoPerfil(p, d.appUrl)).join('')}
</table></td></tr>
<tr><td style="padding:18px 28px 24px;background:${COR.papel};font:12px/1.6 ${SANS};color:${COR.tinta3}">
  Você recebe este resumo porque ativou o alerta por e-mail em seus perfis.
  <a href="${escapar(`${d.appUrl}/perfis`)}" style="color:${COR.tinta2}">Gerenciar perfis e alertas</a> ·
  <a href="${escapar(d.descadastro.pagina)}" style="color:${COR.tinta2}">Não quero mais receber</a>.<br>
  Dados públicos do PNCP. Confira sempre o edital oficial antes de enviar sua proposta.
</td></tr>
</table></td></tr></table>
</body></html>`;

  const texto = [
    `Olá, ${primeiroNome}. Estes editais abertos casaram com seus perfis desde o último aviso:`,
    ...d.perfis.flatMap((p) => {
      const mostrados = p.editais.slice(0, MAX_EDITAIS_POR_PERFIL);
      const restantes = p.editais.length - mostrados.length;
      return [
        '',
        `== ${p.nome} (${plural(p.editais.length, 'edital novo', 'editais novos')}) ==`,
        ...mostrados.map(
          (e) =>
            `\n- ${objeto(e)}\n  ${prazo(e)} · ${local(e)} · ${valor(e)}\n  ${d.appUrl}/?edital=${e.id}`,
        ),
        '',
        restantes > 0
          ? `Ver mais ${plural(restantes, 'edital', 'editais')}: ${p.linkBusca}`
          : `Ver todos: ${p.linkBusca}`,
      ];
    }),
    '',
    `Gerenciar perfis e alertas: ${d.appUrl}/perfis`,
    `Não quero mais receber: ${d.descadastro.pagina}`,
  ].join('\n');

  return {
    para: d.usuario.email,
    assunto,
    html,
    texto,
    // Botão "Cancelar inscrição" do Gmail/Outlook. Exigido pelo Gmail e pelo Yahoo de quem
    // envia em volume; sem ele, os e-mails tendem a ir para o spam.
    cabecalhos: {
      'List-Unsubscribe': `<${d.descadastro.umClique}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
}
