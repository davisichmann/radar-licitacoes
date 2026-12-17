// Formatação no padrão brasileiro. Intl é nativo do navegador: não precisa de biblioteca.

const FUSO = 'America/Sao_Paulo';

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const moedaCompacta = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** R$ 1.234,56 */
export function formatarMoeda(valor: number) {
  return moeda.format(valor);
}

/** R$ 3,6 mi: para listas, onde o valor exato importa menos que a ordem de grandeza. */
export function formatarMoedaCompacta(valor: number) {
  return valor < 10_000 ? moeda.format(valor) : moedaCompacta.format(valor);
}

/** 18/12/2026 */
export function formatarData(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, dateStyle: 'short' }).format(
    new Date(iso),
  );
}

/** 18/12 às 08:00 */
export function formatarDataHora(iso: string) {
  const d = new Date(iso);
  const dia = new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO,
    day: '2-digit',
    month: '2-digit',
  }).format(d);
  const hora = new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO,
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
  return `${dia} às ${hora}`;
}

/** "terça-feira, 16 de dezembro de 2026" */
export function formatarDataPorExtenso(data: Date) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, dateStyle: 'full' }).format(data);
}

/** Dia de calendário em Brasília como número comparável (dias desde 1970). */
function diaEmBrasilia(d: Date) {
  const [ano, mes, dia] = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO })
    .format(d)
    .split('-')
    .map(Number);
  return Date.UTC(ano!, mes! - 1, dia!) / 86_400_000;
}

/**
 * Quantos dias de calendário faltam até o prazo, contando no horário de Brasília.
 * 0 = encerra hoje, 1 = amanhã. Contamos dias de calendário, e não blocos de 24h,
 * porque "encerra amanhã às 8h" é como as pessoas pensam o prazo.
 */
export function diasAte(iso: string, agora: Date = new Date()) {
  return diaEmBrasilia(new Date(iso)) - diaEmBrasilia(agora);
}

export type Urgencia = 'critica' | 'alta' | 'normal';

export function urgencia(dias: number): Urgencia {
  if (dias <= 1) return 'critica';
  if (dias <= 5) return 'alta';
  return 'normal';
}

export function rotuloPrazo(dias: number) {
  if (dias < 0) return 'Encerrado';
  if (dias === 0) return 'Hoje';
  if (dias === 1) return 'Amanhã';
  return `${dias} dias`;
}

/** 01612441000107 -> 01.612.441/0001-07 */
export function formatarCnpj(cnpj: string) {
  return cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

/** Objetos vêm do PNCP muitas vezes em CAIXA ALTA: deixamos legíveis. */
export function suavizarCaixaAlta(texto: string) {
  const letras = texto.replace(/[^A-Za-zÀ-ÿ]/g, '');
  const maiusculas = letras.replace(/[^A-ZÀ-Þ]/g, '').length;
  if (letras.length < 12 || maiusculas / letras.length < 0.8) return texto;
  const minusculo = texto.toLocaleLowerCase('pt-BR');
  return minusculo.charAt(0).toLocaleUpperCase('pt-BR') + minusculo.slice(1);
}
