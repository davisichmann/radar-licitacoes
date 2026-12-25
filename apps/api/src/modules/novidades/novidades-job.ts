import type { Logger } from 'pino';
import type { Queryable } from '../../db/queryable.js';
import { filtrosDoPerfil } from '../perfis/perfil-busca.js';
import { perfisAtivos } from '../perfis/perfis-repository.js';
import { registrarNovidades } from './novidades-repository.js';

export interface ResumoNovidadesJob {
  perfis: number;
  novidades: number;
}

/**
 * Casa todos os perfis ativos com os editais abertos e grava o que for novo.
 * Roda depois de cada coleta: o edital publicado agora aparece no site em até uma hora.
 * Não depende de e-mail. Vale para todo perfil ativo, com ou sem alerta por e-mail ligado.
 */
export async function casarNovidades(opcoes: {
  db: Queryable;
  log: Pick<Logger, 'warn'>;
}): Promise<ResumoNovidadesJob> {
  const { db, log } = opcoes;
  const perfis = await perfisAtivos(db);
  let novidades = 0;
  for (const perfil of perfis) {
    const filtros = filtrosDoPerfil(perfil, perfil.sugestoesDosCnaes);
    // Sem termo de busca (ex.: só um CNAE sem sugestões), o filtro casaria com TODOS os editais.
    if (!filtros.q) {
      log.warn({ perfilId: perfil.id }, 'perfil sem termos de busca; ignorado');
      continue;
    }
    novidades += await registrarNovidades(db, perfil.id, filtros);
  }
  return { perfis: perfis.length, novidades };
}
