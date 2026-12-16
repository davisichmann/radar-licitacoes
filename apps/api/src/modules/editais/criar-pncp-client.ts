import type { Env } from '../../config.js';
import { PncpClient } from './pncp/pncp-client.js';

export function criarPncpClient(env: Pick<Env, 'PNCP_BASE_URL'>) {
  return new PncpClient({ baseUrl: env.PNCP_BASE_URL });
}
