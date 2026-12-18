import nodemailer from 'nodemailer';

export interface Email {
  para: string;
  assunto: string;
  html: string;
  texto: string;
  /** Cabeçalhos extras, ex.: List-Unsubscribe. */
  cabecalhos?: Record<string, string>;
}

/**
 * Quem manda o e-mail é só uma função. O job de alertas não sabe se é SMTP, uma API
 * (Resend, SES...) ou um falso nos testes: trocar de provedor não mexe na regra de negócio.
 */
export type EnviarEmail = (email: Email) => Promise<void>;

export function criarEnviadorSmtp(opcoes: { smtpUrl: string; remetente: string }): EnviarEmail {
  const transporte = nodemailer.createTransport(opcoes.smtpUrl);
  return async (email) => {
    await transporte.sendMail({
      from: opcoes.remetente,
      to: email.para,
      subject: email.assunto,
      html: email.html,
      // Versão em texto puro: alguns clientes e filtros de spam olham para ela.
      text: email.texto,
      headers: email.cabecalhos,
    });
  };
}
