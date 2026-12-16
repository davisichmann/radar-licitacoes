// Coleta manual de um período. Útil para popular o banco pela primeira vez
// ou para reprocessar dias em que a coleta falhou.
//
//   npm run coletar -- 2026-12-14              (um dia)
//   npm run coletar -- 2026-12-01 2026-12-14   (um período)
import { loadEnv } from '../config.js';
import { createDb } from '../db/pool.js';
import { validarData } from '../lib/datas.js';
import { criarLogger } from '../lib/logger.js';
import { coletarPublicacoes } from '../modules/editais/coletor.js';
import { criarPncpClient } from '../modules/editais/criar-pncp-client.js';

const [inicio, fim] = process.argv.slice(2);
if (!inicio) {
  console.error('Uso: npm run coletar -- AAAA-MM-DD [AAAA-MM-DD]');
  process.exit(1);
}
const dataInicial = validarData(inicio);
const dataFinal = validarData(fim ?? inicio);

const env = loadEnv();
const log = criarLogger('coletar');
const db = createDb(env.DATABASE_URL);

try {
  const resumo = await coletarPublicacoes({
    db,
    fonte: criarPncpClient(env),
    dataInicial,
    dataFinal,
    log,
  });
  log.info(resumo, 'coleta concluída');
} finally {
  await db.end();
}
