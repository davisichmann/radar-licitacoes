import { pino } from 'pino';

// Logs em JSON (uma linha por evento): fáceis de filtrar e de mandar para
// ferramentas de monitoramento. É o mesmo formato que o Fastify usa.
export function criarLogger(nome: string) {
  return pino({ name: nome, level: process.env.LOG_LEVEL ?? 'info' });
}
