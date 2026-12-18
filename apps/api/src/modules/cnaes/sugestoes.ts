// Transforma a lista oficial de atividades de um CNAE em sugestões de palavras-chave.
//
// As atividades do IBGE seguem um padrão: "PRODUTO; COMÉRCIO VAREJISTA" ou
// "PRODUTO, COMÉRCIO VAREJISTA DE". O produto (antes do ; ou da vírgula) é o que
// aparece no objeto dos editais: "impressoras", "notebooks", "faxina em prédios".

const CORTES = [
  /;.*/, // tudo depois do ";"
  /,\s*(COMÉRCIO|SERVIÇOS?|FABRICAÇÃO|PRODUÇÃO|INDÚSTRIA|REPARAÇÃO|MANUTENÇÃO|INSTALAÇÃO|EXTRAÇÃO|CULTIVO|CRIAÇÃO|LOCAÇÃO|ALUGUEL|EMPRESA)\b.*$/i,
];

const MAX_CARACTERES = 45;
const MAX_PALAVRAS = 6;
export const MAX_SUGESTOES = 15;

const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function extrairSugestoes(atividades: readonly string[]): string[] {
  const vistas = new Set<string>();
  const sugestoes: string[] = [];

  for (const atividade of atividades) {
    let termo = atividade;
    for (const corte of CORTES) termo = termo.replace(corte, '');
    termo = termo
      .replace(/\s+/g, ' ')
      .replace(/[,.\s-]+$/, '')
      .trim();

    // Termos longos demais viram frases que não aparecem iguais em edital nenhum.
    if (termo.length < 3 || termo.length > MAX_CARACTERES || termo.split(' ').length > MAX_PALAVRAS)
      continue;

    termo = termo.toLocaleLowerCase('pt-BR');
    const chave = semAcento(termo);
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    sugestoes.push(termo);
    if (sugestoes.length === MAX_SUGESTOES) break;
  }
  return sugestoes;
}

/** 4751201 -> 4751-2/01 */
export function formatarCnae(codigo: string) {
  return codigo.replace(/^(\d{4})(\d)(\d{2})$/, '$1-$2/$3');
}
