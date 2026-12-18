-- Up Migration

-- unaccent remove acentos: "licitação" e "licitacao" passam a ser iguais na busca.
CREATE EXTENSION IF NOT EXISTS unaccent;

-- Configuração de busca própria: igual à 'portuguese' (que reduz palavras ao radical,
-- ex.: "aquisições" -> "aquisic"), mas tirando os acentos antes.
CREATE TEXT SEARCH CONFIGURATION pt_br_unaccent (COPY = portuguese);
ALTER TEXT SEARCH CONFIGURATION pt_br_unaccent
  ALTER MAPPING FOR hword, hword_part, word
  WITH unaccent, portuguese_stem;

-- Down Migration

DROP TEXT SEARCH CONFIGURATION IF EXISTS pt_br_unaccent;
DROP EXTENSION IF EXISTS unaccent;
