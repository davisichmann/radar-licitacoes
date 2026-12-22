import { z } from 'zod';

// Valida as variáveis de ambiente na inicialização: se faltar algo, a app
// falha logo no começo com uma mensagem clara, e não no meio de uma requisição.
const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    // Plataformas como o Railway definem PORT; localmente usamos API_PORT (ver loadEnv).
    API_PORT: z.coerce.number().int().positive().default(3333),
    DATABASE_URL: z.string().url(),
    PNCP_BASE_URL: z.string().url().default('https://pncp.gov.br/api/consulta'),
    // Padrão cron: minuto hora dia mês dia-da-semana. "15 * * * *" = todo minuto 15 de cada hora.
    COLETA_CRON: z.string().default('15 * * * *'),
    // smtp://usuario:senha@servidor:porta (smtps:// para TLS). Em dev, o padrão é o Mailpit.
    // Em produção é opcional: sem ela, o site e a coleta funcionam e os alertas por e-mail
    // ficam desligados (útil para subir o site antes de configurar o domínio de e-mail).
    // Vazio conta como ausente: no painel da plataforma é fácil deixar "SMTP_URL=" sem valor.
    SMTP_URL: z.preprocess((v) => (v === '' ? undefined : v), z.string().url().optional()),
    EMAIL_REMETENTE: z.string().default('Radar de Licitações <alertas@radar.local>'),
    APP_URL: z.string().url().default('http://localhost:5173'),
    ALERTAS_CRON: z.string().default('0 7 * * *'),
    // Assina os links de descadastro. Em produção: um valor aleatório e secreto
    // (gere com: node -e "console.log(crypto.randomBytes(32).toString('base64url'))").
    SEGREDO: z.string().min(32).default('segredo-de-desenvolvimento-nao-use-em-producao'),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    // Em produção, os padrões de desenvolvimento são erros de configuração, não conveniência.
    const exigir = (ok: boolean, campo: string, mensagem: string) => {
      if (!ok) ctx.addIssue({ code: 'custom', path: [campo], message: mensagem });
    };
    exigir(
      env.APP_URL.startsWith('https://'),
      'APP_URL',
      'em produção use o endereço https:// do site',
    );
    exigir(
      !env.SEGREDO.startsWith('segredo-de-desenvolvimento'),
      'SEGREDO',
      'defina um segredo próprio',
    );
    if (env.SMTP_URL) {
      exigir(
        !/localhost|127\.0\.0\.1/.test(env.SMTP_URL),
        'SMTP_URL',
        'aponte para o provedor de e-mail (ou deixe vazio para desligar os alertas)',
      );
      exigir(
        !env.EMAIL_REMETENTE.includes('radar.local'),
        'EMAIL_REMETENTE',
        'use um endereço do seu domínio',
      );
    }
  })
  .transform((env) => ({
    ...env,
    SMTP_URL: env.SMTP_URL ?? (env.NODE_ENV === 'production' ? undefined : 'smtp://localhost:1025'),
  }));

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse({ ...source, API_PORT: source.PORT ?? source.API_PORT });
  if (!parsed.success) {
    throw new Error(`Variáveis de ambiente inválidas:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
