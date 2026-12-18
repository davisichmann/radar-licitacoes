import { describe, expect, it } from 'vitest';
import { gerarHashDeSenha, verificarSenha } from './senhas.js';

describe('senhas', () => {
  it('verifica a senha certa e recusa a errada', async () => {
    const hash = await gerarHashDeSenha('correto cavalo bateria grampo');
    expect(await verificarSenha('correto cavalo bateria grampo', hash)).toBe(true);
    expect(await verificarSenha('correto cavalo bateria grampO', hash)).toBe(false);
  });

  it('nunca guarda a senha e gera hashes diferentes para a mesma senha (sal)', async () => {
    const a = await gerarHashDeSenha('minha-senha-123');
    const b = await gerarHashDeSenha('minha-senha-123');
    expect(a).not.toContain('minha-senha-123');
    expect(a).not.toBe(b);
    expect(a).toMatch(/^scrypt\$32768\$8\$1\$/);
  });

  it('recusa formatos desconhecidos', async () => {
    expect(await verificarSenha('x', 'md5$abc')).toBe(false);
  });
});
