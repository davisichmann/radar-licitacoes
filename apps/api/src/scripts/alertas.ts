// Roda o job de alertas agora, sem esperar o horário do worker.
// Útil em desenvolvimento (os e-mails aparecem no Mailpit, http://localhost:8025)
// e para reenviar depois de um problema no SMTP.
//
//   npm run alertas
import { loadEnv } from '../config.js';
import { createDb } from '../db/pool.js';
import { comTrava, TRAVAS } from '../db/trava.js';
import { criarLogger } from '../lib/logger.js';
import { executarAlertas } from '../modules/alertas/alertas-job.js';
import { criarEnviadorSmtp } from '../modules/alertas/email.js';

const env = loadEnv();
const log = criarLogger('alertas');
if (!env.SMTP_URL) {
  log.error(
    {},
    'SMTP_URL não configurada: configure o provedor de e-mail antes de rodar os alertas',
  );
  process.exit(1);
}
const smtpUrl = env.SMTP_URL;
const db = createDb(env.DATABASE_URL);

try {
  const enviar = criarEnviadorSmtp({ smtpUrl, remetente: env.EMAIL_REMETENTE });
  const resumo = await comTrava(db, TRAVAS.alertas, (client) =>
    executarAlertas({ db: client, enviar, appUrl: env.APP_URL, segredo: env.SEGREDO, log }),
  );
  if (resumo) log.info(resumo, 'alertas concluídos');
  else log.warn({}, 'alertas já estão rodando no worker; tente de novo em instantes');
} finally {
  await db.end();
}
