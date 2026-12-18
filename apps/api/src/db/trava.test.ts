import { afterAll, describe, expect, it } from 'vitest';
import { loadEnv } from '../config.js';
import { createDb } from './pool.js';
import { comTrava } from './trava.js';

const pool = createDb(loadEnv().DATABASE_URL);
afterAll(() => pool.end());

describe('comTrava', () => {
  it('não deixa a mesma tarefa rodar duas vezes ao mesmo tempo, e solta a trava no fim', async () => {
    let liberar!: () => void;
    let avisarQueComecou!: () => void;
    const comecou = new Promise<void>((r) => (avisarQueComecou = r));
    const primeira = comTrava(pool, 99_001, () => {
      // Só chega aqui depois de pegar a trava: daí em diante a segunda tem que ser recusada.
      avisarQueComecou();
      return new Promise<string>((r) => (liberar = () => r('primeira')));
    });
    await comecou;

    expect(await comTrava(pool, 99_001, async () => 'segunda')).toBeNull();

    liberar();
    expect(await primeira).toBe('primeira');
    expect(await comTrava(pool, 99_001, async () => 'terceira')).toBe('terceira');
  });

  it('solta a trava mesmo se a tarefa falhar', async () => {
    await expect(
      comTrava(pool, 99_002, async () => {
        throw new Error('falhou');
      }),
    ).rejects.toThrow('falhou');
    expect(await comTrava(pool, 99_002, async () => 'ok')).toBe('ok');
  });
});
