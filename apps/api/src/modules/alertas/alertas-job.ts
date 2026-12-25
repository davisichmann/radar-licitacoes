import type { Logger } from 'pino';
import type { Queryable } from '../../db/queryable.js';
import { filtrosDoPerfil } from '../perfis/perfil-busca.js';
import { perfisAtivos } from '../perfis/perfis-repository.js';
import {
  descartarAlertasVencidos,
  marcarEnviados,
  pendentesPorUsuario,
  registrarAlertas,
  registrarFalha,
} from './alertas-repository.js';
import { linksDeDescadastro } from './descadastro.js';
import { linkDaBusca, montarEmailDeAlerta } from './email-alerta.js';
import type { EnviarEmail } from './email.js';

export interface ResumoAlertas {
  perfis: number;
  alertasNovos: number;
  descartados: number;
  emailsEnviados: number;
  emailsComFalha: number;
}

/**
 * Alertas em duas fases (o padrão "outbox"):
 *
 * 1. Casar: para cada perfil, grava em `alertas` (status pendente) os editais abertos que
 *    casam e ainda não foram avisados. A busca é a mesma da tela e da prévia.
 * 2. Enviar: junta os pendentes por usuário, manda UM e-mail por pessoa e marca como enviados.
 *
 * Por que não buscar e mandar direto? Porque a tabela vira a memória do sistema: se o SMTP
 * cair, os pendentes continuam lá e saem na próxima execução; se o job rodar duas vezes,
 * a chave única impede alerta repetido.
 *
 * Garantia: "pelo menos uma vez". Se o processo morrer entre o envio e a marcação, o e-mail
 * pode sair de novo no dia seguinte. Para alertas, repetir raramente é melhor que perder.
 */
export async function executarAlertas(opcoes: {
  db: Queryable;
  enviar: EnviarEmail;
  appUrl: string;
  /** Chave que assina os links de descadastro (a mesma da API). */
  segredo: string;
  log: Pick<Logger, 'info' | 'warn' | 'error'>;
  agora?: Date;
}): Promise<ResumoAlertas> {
  const { db, enviar, appUrl, segredo, log } = opcoes;

  // ---- Fase 1: casar ----
  const perfis = (await perfisAtivos(db)).filter((p) => p.alertaEmail);
  const linkPorPerfil = new Map<number, string>();
  let alertasNovos = 0;
  for (const perfil of perfis) {
    const filtros = filtrosDoPerfil(perfil, perfil.sugestoesDosCnaes);
    // Sem termo de busca (ex.: só um CNAE sem sugestões), o filtro casaria com TODOS os editais.
    if (!filtros.q) {
      log.warn({ perfilId: perfil.id }, 'perfil sem termos de busca; ignorado');
      continue;
    }
    linkPorPerfil.set(perfil.id, linkDaBusca(appUrl, filtros));
    alertasNovos += await registrarAlertas(db, perfil.id, filtros);
  }
  const descartados = await descartarAlertasVencidos(db);

  // ---- Fase 2: enviar ----
  let emailsEnviados = 0;
  let emailsComFalha = 0;
  for (const resumo of await pendentesPorUsuario(db)) {
    const email = montarEmailDeAlerta({
      usuario: resumo.usuario,
      perfis: resumo.perfis.map((p) => ({
        nome: p.nome,
        editais: p.editais,
        linkBusca: linkPorPerfil.get(p.id) ?? `${appUrl}/perfis`,
      })),
      appUrl,
      descadastro: linksDeDescadastro(appUrl, segredo, resumo.usuario.id),
      agora: opcoes.agora,
    });
    try {
      await enviar(email);
      await marcarEnviados(db, resumo.alertaIds);
      emailsEnviados++;
    } catch (erro) {
      // Um e-mail com problema não impede os dos outros usuários.
      emailsComFalha++;
      const mensagem = erro instanceof Error ? erro.message : String(erro);
      await registrarFalha(db, resumo.alertaIds, mensagem);
      log.error({ err: erro, usuarioId: resumo.usuario.id }, 'falha ao enviar alerta');
    }
  }

  return { perfis: perfis.length, alertasNovos, descartados, emailsEnviados, emailsComFalha };
}
