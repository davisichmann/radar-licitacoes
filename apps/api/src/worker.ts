// Segundo ponto de entrada da aplicação (o primeiro é o server.ts).
// Mesmo código, outro processo: a API atende usuários, o worker faz trabalho agendado.
// Se a coleta travar ou pesar, a API continua respondendo normalmente.
import { Cron } from 'croner';
import { loadEnv } from './config.js';
import { createDb } from './db/pool.js';
import { comTrava, TRAVAS } from './db/trava.js';
import { hojeEmBrasilia, somarDias } from './lib/datas.js';
import { criarLogger } from './lib/logger.js';
import { executarAlertas } from './modules/alertas/alertas-job.js';
import { criarEnviadorSmtp, type EnviarEmail } from './modules/alertas/email.js';
import { coletarPublicacoes } from './modules/editais/coletor.js';
import { criarPncpClient } from './modules/editais/criar-pncp-client.js';
import { casarNovidades } from './modules/novidades/novidades-job.js';

const env = loadEnv();
const log = criarLogger('worker');
const db = createDb(env.DATABASE_URL);
const fonte = criarPncpClient(env);

async function coletar() {
  // Ontem + hoje: o que foi publicado entre a última execução de ontem e a meia-noite
  // só é pego se a janela incluir o dia anterior.
  const hoje = hojeEmBrasilia();
  const dataInicial = somarDias(hoje, -1);
  log.info({ dataInicial, dataFinal: hoje }, 'coleta iniciada');
  try {
    const resumo = await coletarPublicacoes({ db, fonte, dataInicial, dataFinal: hoje, log });
    log.info(resumo, 'coleta concluída');
  } catch (erro) {
    log.error({ err: erro }, 'coleta falhou');
  }
  // Mesmo se a coleta falhar no meio, o que já entrou no banco pode virar novidade.
  try {
    const resumo = await casarNovidades({ db, log });
    log.info(resumo, 'novidades atualizadas');
  } catch (erro) {
    log.error({ err: erro }, 'novidades falharam');
  }
}

async function alertar(enviar: EnviarEmail) {
  log.info({}, 'alertas iniciados');
  try {
    // A trava protege contra dois workers ao mesmo tempo (ex.: durante um deploy, o velho
    // e o novo convivem por alguns segundos). Sem ela, o mesmo e-mail poderia sair duas vezes.
    const resumo = await comTrava(db, TRAVAS.alertas, (client) =>
      executarAlertas({ db: client, enviar, appUrl: env.APP_URL, segredo: env.SEGREDO, log }),
    );
    if (resumo) log.info(resumo, 'alertas concluídos');
    else log.warn({}, 'alertas já estão rodando em outro processo; execução pulada');
  } catch (erro) {
    log.error({ err: erro }, 'alertas falharam');
  }
}

const jobColeta = new Cron(env.COLETA_CRON, {
  timezone: 'America/Sao_Paulo',
  // protect: se a coleta anterior ainda estiver rodando, pula esta execução em vez de rodar duas juntas.
  protect: () => log.warn({}, 'coleta anterior ainda em andamento; execução pulada'),
});
// Uma vez por dia: alerta é um resumo diário, e não uma notificação a cada edital.
// Não roda ao subir o worker, senão cada reinício (deploy) mandaria e-mail fora de hora.
// Sem SMTP_URL (produção antes de configurar o e-mail), os alertas nem são agendados:
// melhor não registrar nada do que marcar alertas como "falhou" por falta de servidor.
const smtpUrl = env.SMTP_URL;
const jobAlertas = smtpUrl
  ? new Cron(env.ALERTAS_CRON, {
      timezone: 'America/Sao_Paulo',
      protect: () => log.warn({}, 'alertas anteriores ainda em andamento; execução pulada'),
    })
  : null;
if (!smtpUrl) log.warn({}, 'SMTP_URL não configurada: alertas por e-mail desligados');

log.info(
  {
    coleta: env.COLETA_CRON,
    proximaColeta: jobColeta.nextRun(),
    alertas: jobAlertas ? env.ALERTAS_CRON : 'desligados',
    proximosAlertas: jobAlertas?.nextRun() ?? null,
  },
  'worker iniciado',
);
jobColeta.schedule(coletar);
if (jobAlertas && smtpUrl) {
  const enviar = criarEnviadorSmtp({ smtpUrl, remetente: env.EMAIL_REMETENTE });
  jobAlertas.schedule(() => alertar(enviar));
}
void coletar(); // roda uma vez ao subir, sem esperar o próximo horário

for (const sinal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sinal, async () => {
    log.info({ sinal }, 'encerrando worker');
    jobColeta.stop();
    jobAlertas?.stop();
    await db.end();
    process.exit(0);
  });
}
