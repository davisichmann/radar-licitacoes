// Datas "de calendário" (sem hora) circulam como texto 'AAAA-MM-DD'.
// Evitamos objetos Date para elas porque um Date sempre carrega fuso horário,
// e "dia 14" em UTC pode ser "dia 13" em Brasília.

const FUSO_BRASILIA = 'America/Sao_Paulo';

/** Data de hoje no calendário de Brasília, ex.: '2026-12-15'. */
export function hojeEmBrasilia(agora: Date = new Date()): string {
  // en-CA formata como AAAA-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO_BRASILIA }).format(agora);
}

/** Soma (ou subtrai) dias de uma data 'AAAA-MM-DD'. */
export function somarDias(data: string, dias: number): string {
  const d = new Date(`${data}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Valida e normaliza uma data 'AAAA-MM-DD'; lança erro se for inválida (ex.: 2026-02-30). */
export function validarData(data: string): string {
  const d = new Date(`${data}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(data) ||
    Number.isNaN(d.getTime()) ||
    d.toISOString().slice(0, 10) !== data
  ) {
    throw new Error(`Data inválida: "${data}" (use AAAA-MM-DD)`);
  }
  return data;
}

/**
 * O PNCP manda data e hora sem fuso ('2026-12-18T08:00:01'), no horário de Brasília.
 * Acrescentamos o -03:00 para o Postgres gravar o instante certo em timestamptz.
 * O Brasil não tem horário de verão desde 2019, então o deslocamento é sempre -03:00
 * (e a Lei 14.133 é de 2021, então não há editais anteriores a isso no nosso escopo).
 */
export function dataHoraBrasiliaParaIso(valor: string): string {
  if (/([+-]\d{2}:\d{2}|Z)$/.test(valor)) return valor; // já veio com fuso
  return `${valor}-03:00`;
}
