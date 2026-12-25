-- Up Migration

-- Editais que o usuário marcou para acompanhar. É por usuário, e não por perfil:
-- "vou disputar este" é uma decisão da empresa, venha o edital de que perfil vier.
CREATE TABLE editais_salvos (
  usuario_id  bigint NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  edital_id   bigint NOT NULL REFERENCES editais (id) ON DELETE CASCADE,
  salvo_em    timestamptz NOT NULL DEFAULT now(),

  -- Salvar duas vezes é o mesmo que salvar uma: a chave primária garante.
  PRIMARY KEY (usuario_id, edital_id)
);

-- Down Migration

DROP TABLE IF EXISTS editais_salvos;
