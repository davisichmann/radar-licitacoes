-- Up Migration

-- Sessões de login. O navegador guarda um token aleatório num cookie; aqui guardamos
-- só o HASH dele (sha256). Se o banco vazar, quem tiver a cópia não consegue usar
-- as sessões: precisaria do token original, que só existe no navegador do usuário.
CREATE TABLE sessoes (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  token_hash     bytea NOT NULL UNIQUE,
  usuario_id     bigint NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  criada_em      timestamptz NOT NULL DEFAULT now(),
  expira_em      timestamptz NOT NULL,
  user_agent     text
);
CREATE INDEX sessoes_usuario_idx ON sessoes (usuario_id);
CREATE INDEX sessoes_expira_idx ON sessoes (expira_em);

-- array_to_string não é IMMUTABLE no Postgres (para alguns tipos o resultado depende
-- de configurações da sessão), e colunas geradas só aceitam funções IMMUTABLE.
-- Para text[] o resultado é sempre o mesmo, então declaramos um "embrulho" imutável.
CREATE FUNCTION texto_de_lista(lista text[]) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  RETURN array_to_string(lista, ' ');

-- Classificação CNAE 2.3 (subclasses), importada da API do IBGE (npm run cnaes:importar).
CREATE TABLE cnaes (
  codigo      char(7) PRIMARY KEY,           -- 4751201 (formatado: 4751-2/01)
  descricao   text NOT NULL,
  atividades  text[] NOT NULL DEFAULT '{}',  -- lista oficial de atividades do IBGE
  sugestoes   text[] NOT NULL DEFAULT '{}',  -- palavras-chave derivadas das atividades
  busca       tsvector GENERATED ALWAYS AS (
                setweight(to_tsvector('pt_br_unaccent', descricao), 'A') ||
                setweight(to_tsvector('pt_br_unaccent', texto_de_lista(atividades)), 'B')
              ) STORED
);
CREATE INDEX cnaes_busca_idx ON cnaes USING gin (busca);

-- Down Migration

DROP TABLE IF EXISTS cnaes;
DROP FUNCTION IF EXISTS texto_de_lista(text[]);
DROP TABLE IF EXISTS sessoes;
