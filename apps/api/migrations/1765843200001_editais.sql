-- Up Migration

CREATE TABLE editais (
  id                          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  -- Identificador único do PNCP (ex.: "01612441000107-1-000181/2026").
  -- É a chave usada para fazer upsert quando o edital for atualizado.
  numero_controle_pncp        text NOT NULL UNIQUE,

  orgao_cnpj                  char(14) NOT NULL,
  orgao_razao_social          text NOT NULL,
  orgao_esfera                char(1),            -- F federal, E estadual, M municipal, D distrital
  ano_compra                  smallint NOT NULL,
  sequencial_compra           integer NOT NULL,

  unidade_nome                text,
  uf                          char(2) NOT NULL,
  municipio_nome              text,
  municipio_ibge              char(7),

  modalidade_id               smallint NOT NULL,
  modalidade_nome             text NOT NULL,
  situacao_id                 smallint NOT NULL,
  situacao_nome               text NOT NULL,

  objeto                      text NOT NULL,
  informacao_complementar     text,

  -- numeric e não float: dinheiro precisa de precisão exata.
  -- NULL quando o órgão não divulga o valor (orçamento sigiloso).
  valor_estimado              numeric(18, 2),
  srp                         boolean NOT NULL DEFAULT false, -- Sistema de Registro de Preços

  data_publicacao             timestamptz NOT NULL,
  data_abertura_proposta      timestamptz,
  data_encerramento_proposta  timestamptz,       -- o prazo que importa no painel
  data_atualizacao_pncp       timestamptz NOT NULL,

  link_sistema_origem         text,

  -- Resposta original da API. Se amanhã quisermos um campo novo,
  -- reprocessamos daqui sem precisar baixar tudo de novo.
  payload                     jsonb NOT NULL,

  -- Coluna gerada: o Postgres recalcula sozinha a cada INSERT/UPDATE.
  -- Pesos: A (objeto) vale mais que B (informação complementar) e C (órgão).
  busca                       tsvector GENERATED ALWAYS AS (
                                setweight(to_tsvector('pt_br_unaccent', objeto), 'A') ||
                                setweight(to_tsvector('pt_br_unaccent', coalesce(informacao_complementar, '')), 'B') ||
                                setweight(to_tsvector('pt_br_unaccent', orgao_razao_social), 'C')
                              ) STORED,

  criado_em                   timestamptz NOT NULL DEFAULT now(),
  atualizado_em               timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT editais_valor_positivo CHECK (valor_estimado IS NULL OR valor_estimado >= 0)
);

-- GIN é o índice próprio para tsvector: permite buscar palavras sem ler a tabela toda.
CREATE INDEX editais_busca_idx         ON editais USING gin (busca);
CREATE INDEX editais_encerramento_idx  ON editais (data_encerramento_proposta);
CREATE INDEX editais_publicacao_idx    ON editais (data_publicacao);
CREATE INDEX editais_uf_idx            ON editais (uf);

-- Registro de cada execução do coletor: o que foi buscado, quando e se deu certo.
-- Serve para saber de onde continuar e para investigar falhas.
CREATE TABLE coletas (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  iniciada_em     timestamptz NOT NULL DEFAULT now(),
  finalizada_em   timestamptz,
  janela_inicio   date NOT NULL,
  janela_fim      date NOT NULL,
  status          text NOT NULL DEFAULT 'em_andamento'
                  CHECK (status IN ('em_andamento', 'sucesso', 'falha')),
  registros       integer NOT NULL DEFAULT 0,
  erro            text
);

-- Down Migration

DROP TABLE IF EXISTS coletas;
DROP TABLE IF EXISTS editais;
