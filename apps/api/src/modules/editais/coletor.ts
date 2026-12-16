import type { Queryable } from '../../db/queryable.js';
import { mapearContratacao } from './edital-mapper.js';
import { upsertEdital } from './edital-repository.js';
import { contratacaoSchema } from './pncp/contratacao-schema.js';
import type { ConsultaPublicacoes, PaginaPncp } from './pncp/pncp-client.js';

/**
 * Modalidades em que uma empresa pode disputar (códigos do PNCP).
 * Ficam de fora: 1 e 13 (leilão: o governo vendendo bens), 9 (inexigibilidade:
 * sem competição), 2, 3, 10 e 11 (raras e com dinâmica própria).
 */
export const MODALIDADES_COLETADAS = [
  4, // Concorrência - Eletrônica
  5, // Concorrência - Presencial
  6, // Pregão - Eletrônico
  7, // Pregão - Presencial
  8, // Dispensa
  12, // Credenciamento
] as const;

/** O que o coletor precisa de uma fonte de dados. O PncpClient atende; nos testes usamos uma falsa. */
export interface FonteContratacoes {
  contratacoesPublicadas(consulta: ConsultaPublicacoes): AsyncIterable<PaginaPncp>;
}

export interface Logger {
  info(obj: object, msg?: string): void;
  warn(obj: object, msg?: string): void;
}

export interface ResumoColeta {
  coletaId: number;
  inseridos: number;
  atualizados: number;
  inalterados: number;
  invalidos: number;
}

interface ColetarOpcoes {
  db: Queryable;
  fonte: FonteContratacoes;
  dataInicial: string;
  dataFinal: string;
  modalidades?: readonly number[];
  log?: Logger;
}

const logMudo: Logger = { info: () => {}, warn: () => {} };

/**
 * Busca as contratações publicadas no período e grava no banco.
 * Registra a execução na tabela coletas, com sucesso ou falha.
 */
export async function coletarPublicacoes({
  db,
  fonte,
  dataInicial,
  dataFinal,
  modalidades = MODALIDADES_COLETADAS,
  log = logMudo,
}: ColetarOpcoes): Promise<ResumoColeta> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO coletas (janela_inicio, janela_fim) VALUES ($1, $2) RETURNING id`,
    [dataInicial, dataFinal],
  );
  const resumo: ResumoColeta = {
    coletaId: Number(rows[0]!.id),
    inseridos: 0,
    atualizados: 0,
    inalterados: 0,
    invalidos: 0,
  };

  try {
    for (const modalidade of modalidades) {
      for await (const pagina of fonte.contratacoesPublicadas({
        dataInicial,
        dataFinal,
        modalidade,
      })) {
        for (const item of pagina.itens) {
          const validado = contratacaoSchema.safeParse(item);
          if (!validado.success) {
            // Um registro ruim não derruba a coleta inteira: anotamos e seguimos.
            resumo.invalidos++;
            log.warn(
              {
                numeroControle: (item as { numeroControlePNCP?: unknown })?.numeroControlePNCP,
                problemas: validado.error.issues.slice(0, 3),
              },
              'contratação ignorada: formato inesperado',
            );
            continue;
          }
          const resultado = await upsertEdital(db, mapearContratacao(validado.data, item));
          if (resultado === 'inserido') resumo.inseridos++;
          else if (resultado === 'atualizado') resumo.atualizados++;
          else resumo.inalterados++;
        }
        log.info(
          { modalidade, pagina: pagina.numeroPagina, totalPaginas: pagina.totalPaginas },
          'página coletada',
        );
      }
    }

    await db.query(
      `UPDATE coletas SET status = 'sucesso', finalizada_em = now(), registros = $2 WHERE id = $1`,
      [resumo.coletaId, resumo.inseridos + resumo.atualizados],
    );
    return resumo;
  } catch (erro) {
    // O que já foi gravado fica: o upsert garante que a próxima execução completa o resto.
    await db.query(
      `UPDATE coletas SET status = 'falha', finalizada_em = now(), registros = $2, erro = $3 WHERE id = $1`,
      [resumo.coletaId, resumo.inseridos + resumo.atualizados, String(erro)],
    );
    throw erro;
  }
}
