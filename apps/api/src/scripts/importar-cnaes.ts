// Importa as subclasses da CNAE 2.3 da API pública do IBGE para a tabela cnaes.
// Rodar uma vez (e de novo quando o IBGE atualizar a classificação):
//
//   npm run cnaes:importar
import { z } from 'zod';
import { loadEnv } from '../config.js';
import { createDb } from '../db/pool.js';
import { salvarCnae } from '../modules/cnaes/cnaes-repository.js';
import { extrairSugestoes } from '../modules/cnaes/sugestoes.js';

const URL_IBGE = 'https://servicodados.ibge.gov.br/api/v2/cnae/subclasses';

const subclasseSchema = z.object({
  id: z.string().regex(/^\d{7}$/),
  descricao: z.string(),
  atividades: z.array(z.string()).nullish(),
});

const env = loadEnv();
const db = createDb(env.DATABASE_URL);

try {
  console.log(`Baixando ${URL_IBGE} ...`);
  const resposta = await fetch(URL_IBGE, { signal: AbortSignal.timeout(60_000) });
  if (!resposta.ok) throw new Error(`IBGE respondeu ${resposta.status}`);
  const subclasses = z.array(subclasseSchema).parse(await resposta.json());

  // Uma transação: ou importa tudo, ou nada (sem tabela pela metade se algo falhar).
  const cliente = await db.connect();
  try {
    await cliente.query('BEGIN');
    for (const s of subclasses) {
      const atividades = s.atividades ?? [];
      await salvarCnae(cliente, {
        codigo: s.id,
        descricao: s.descricao,
        atividades,
        sugestoes: extrairSugestoes(atividades),
      });
    }
    await cliente.query('COMMIT');
  } catch (erro) {
    await cliente.query('ROLLBACK');
    throw erro;
  } finally {
    cliente.release();
  }

  const semSugestao = subclasses.filter((s) => !extrairSugestoes(s.atividades ?? []).length).length;
  console.log(
    `${subclasses.length} subclasses importadas (${semSugestao} sem sugestões de palavras-chave).`,
  );
} finally {
  await db.end();
}
