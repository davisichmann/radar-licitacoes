-- Up Migration

-- "descartado": o alerta deixou de fazer sentido antes de ser enviado
-- (o prazo do edital acabou, ou o usuário pausou o perfil / desligou o e-mail).
-- Fica registrado em vez de apagado: assim o edital não volta a ser avisado depois.
ALTER TABLE alertas DROP CONSTRAINT alertas_status_check;
ALTER TABLE alertas ADD CONSTRAINT alertas_status_check
  CHECK (status IN ('pendente', 'enviado', 'falhou', 'descartado'));

-- Down Migration

UPDATE alertas SET status = 'falhou', erro = 'descartado' WHERE status = 'descartado';
ALTER TABLE alertas DROP CONSTRAINT alertas_status_check;
ALTER TABLE alertas ADD CONSTRAINT alertas_status_check
  CHECK (status IN ('pendente', 'enviado', 'falhou'));
