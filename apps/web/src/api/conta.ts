import { requisitar } from './cliente';

export interface Usuario {
  id: number;
  nome: string;
  email: string;
}

export const entrar = (dados: { email: string; senha: string }) =>
  requisitar<Usuario>('/auth/login', { metodo: 'POST', corpo: dados });

export const criarConta = (dados: { nome: string; email: string; senha: string }) =>
  requisitar<Usuario>('/auth/cadastro', { metodo: 'POST', corpo: dados });

export const sair = () => requisitar<void>('/auth/logout', { metodo: 'POST', corpo: {} });

export const usuarioAtual = (signal?: AbortSignal) => requisitar<Usuario>('/auth/eu', { signal });

/** Link "Não quero mais receber" dos e-mails: desliga o alerta por e-mail de todos os perfis. */
export const descadastrar = (token: string) =>
  requisitar<{ descadastrado: true; perfisAfetados: number }>(
    `/alertas/descadastrar?t=${encodeURIComponent(token)}`,
    { metodo: 'POST' },
  );
