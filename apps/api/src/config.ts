import { z } from 'zod';

// Valida as variáveis de ambiente na inicialização: se faltar algo, a app
// falha logo no começo com uma mensagem clara, e não no meio de uma requisição.
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(3333),
  DATABASE_URL: z.string().url(),
  PNCP_BASE_URL: z.string().url().default('https://pncp.gov.br/api/consulta'),
  // Padrão cron: minuto hora dia mês dia-da-semana. "15 * * * *" = todo minuto 15 de cada hora.
  COLETA_CRON: z.string().default('15 * * * *'),
  // smtp://usuario:senha@servidor:porta. Em dev aponta para o Mailpit.
  SMTP_URL: z.string().url().default('smtp://localhost:1025'),
  EMAIL_REMETENTE: z.string().default('Radar de Licitações <alertas@radar.local>'),
  APP_URL: z.string().url().default('http://localhost:5173'),
  ALERTAS_CRON: z.string().default('0 7 * * *'),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    throw new Error(`Variáveis de ambiente inválidas:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
