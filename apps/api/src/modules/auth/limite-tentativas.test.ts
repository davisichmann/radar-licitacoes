import { describe, expect, it } from 'vitest';
import { usarAppDeTeste } from '../../test/app-de-teste.js';

// Arquivo separado: aqui a app é criada com um limite baixo de propósito.
const { app } = usarAppDeTeste({ limiteTentativas: 3 });

describe('limite de tentativas de login', () => {
  it('bloqueia com 429 depois de muitas tentativas do mesmo IP', async () => {
    const tentar = () =>
      app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email: 'a@exemplo.com', senha: 'chute-123' },
      });

    const status = [];
    for (let i = 0; i < 4; i++) status.push((await tentar()).statusCode);

    expect(status).toEqual([401, 401, 401, 429]);
  });
});
