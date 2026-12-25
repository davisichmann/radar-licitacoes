-- Up Migration

-- Cada linha = um edital que casou com um perfil. É a "caixa de novidades" do site:
-- visto_em vazio quer dizer que o usuário ainda não abriu o edital.
-- Separada de `alertas` de propósito: alertas é a fila de envio de um canal (e-mail,
-- WhatsApp), com tentativas e erros; esta tabela só diz "o Radar encontrou isto para você".
CREATE TABLE perfil_editais (
  perfil_id      bigint NOT NULL REFERENCES perfis (id) ON DELETE CASCADE,
  edital_id      bigint NOT NULL REFERENCES editais (id) ON DELETE CASCADE,
  encontrado_em  timestamptz NOT NULL DEFAULT now(),
  visto_em       timestamptz,

  -- A chave primária também deduplica: rodar o casamento duas vezes não cria repetição.
  PRIMARY KEY (perfil_id, edital_id)
);
-- O contador do menu procura só os não vistos de um perfil.
CREATE INDEX perfil_editais_nao_vistos_idx ON perfil_editais (perfil_id) WHERE visto_em IS NULL;

-- Down Migration

DROP TABLE IF EXISTS perfil_editais;
