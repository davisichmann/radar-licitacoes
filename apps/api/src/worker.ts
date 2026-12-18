// Segundo ponto de entrada da aplicação (o primeiro é o server.ts).
// Mesmo código, outro processo: a API atende usuários, o worker faz trabalho agendado.
// Se a coleta travar ou pesar, a API continua respondendo normalmente.
import { Cron } from 'croner';
import { loadEnv } from './config.js';
import { createDb } from './db/pool.js';
import { hojeEmBrasilia, somarDias } from './lib/datas.js';
import { criarLogger } from './lib/logger.js';
import { coletarPublicacoes } from './modules/editais/coletor.js';
import { criarPncpClient } from './modules/editais/criar-pncp-client.js';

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
}

const job = new Cron(env.COLETA_CRON, {
  timezone: 'America/Sao_Paulo',
  // protect: se a coleta anterior ainda estiver rodando, pula esta execução em vez de rodar duas juntas.
  protect: () => log.warn({}, 'coleta anterior ainda em andamento; execução pulada'),
});

log.info({ cron: env.COLETA_CRON, proxima: job.nextRun() }, 'worker iniciado');
job.schedule(coletar);
void coletar(); // roda uma vez ao subir, sem esperar o próximo horário

for (const sinal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sinal, async () => {
    log.info({ sinal }, 'encerrando worker');
    job.stop();
    await db.end();
    process.exit(0);
  });
}
