// Roda o job de alertas agora, sem esperar o horário do worker.
// Útil em desenvolvimento (os e-mails aparecem no Mailpit, http://localhost:8025)
// e para reenviar depois de um problema no SMTP.
//
//   npm run alertas
import { loadEnv } from '../config.js';
import { createDb } from '../db/pool.js';
import { criarLogger } from '../lib/logger.js';
import { executarAlertas } from '../modules/alertas/alertas-job.js';
import { criarEnviadorSmtp } from '../modules/alertas/email.js';

const env = loadEnv();
const log = criarLogger('alertas');
const db = createDb(env.DATABASE_URL);

try {
  const resumo = await executarAlertas({
    db,
    enviar: criarEnviadorSmtp({ smtpUrl: env.SMTP_URL, remetente: env.EMAIL_REMETENTE }),
    appUrl: env.APP_URL,
    log,
  });
  log.info(resumo, 'alertas concluídos');
} finally {
  await db.end();
}
