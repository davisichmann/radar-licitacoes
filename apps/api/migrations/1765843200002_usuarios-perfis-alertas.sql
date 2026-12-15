-- Up Migration

CREATE TABLE usuarios (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome          text NOT NULL,
  email         text NOT NULL,
  senha_hash    text NOT NULL,
  whatsapp      text,                      -- formato E.164, ex.: +5541999998888
  criado_em     timestamptz NOT NULL DEFAULT now()
);
-- Único sem diferenciar maiúsculas: Ana@x.com e ana@x.com são o mesmo usuário.
CREATE UNIQUE INDEX usuarios_email_idx ON usuarios (lower(email));

-- Um usuário pode ter vários perfis (ex.: "Material de limpeza" e "Serviços de TI").
CREATE TABLE perfis (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id       bigint NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  nome             text NOT NULL,

  -- Arrays em vez de tabelas de ligação: são listas curtas, sempre lidas junto com o perfil.
  palavras_chave   text[] NOT NULL DEFAULT '{}',
  cnaes            text[] NOT NULL DEFAULT '{}',
  ufs              char(2)[] NOT NULL DEFAULT '{}',  -- vazio = Brasil inteiro
  modalidades      smallint[] NOT NULL DEFAULT '{}', -- vazio = todas

  valor_minimo     numeric(18, 2),
  valor_maximo     numeric(18, 2),

  alerta_email     boolean NOT NULL DEFAULT true,
  alerta_whatsapp  boolean NOT NULL DEFAULT false,
  ativo            boolean NOT NULL DEFAULT true,

  criado_em        timestamptz NOT NULL DEFAULT now(),
  atualizado_em    timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT perfis_faixa_valor CHECK (
    valor_minimo IS NULL OR valor_maximo IS NULL OR valor_minimo <= valor_maximo
  ),
  CONSTRAINT perfis_tem_criterio CHECK (
    cardinality(palavras_chave) > 0 OR cardinality(cnaes) > 0
  )
);
CREATE INDEX perfis_usuario_idx ON perfis (usuario_id);

-- Cada linha = um edital que casou com um perfil e precisa ser (ou já foi) avisado.
CREATE TABLE alertas (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  perfil_id    bigint NOT NULL REFERENCES perfis (id) ON DELETE CASCADE,
  edital_id    bigint NOT NULL REFERENCES editais (id) ON DELETE CASCADE,
  canal        text NOT NULL CHECK (canal IN ('email', 'whatsapp')),
  status       text NOT NULL DEFAULT 'pendente'
               CHECK (status IN ('pendente', 'enviado', 'falhou')),
  tentativas   smallint NOT NULL DEFAULT 0,
  enviado_em   timestamptz,
  erro         text,
  criado_em    timestamptz NOT NULL DEFAULT now(),

  -- Garantia no banco: o mesmo edital nunca é avisado duas vezes no mesmo canal para o mesmo perfil,
  -- mesmo que o job de alertas rode duas vezes por engano.
  CONSTRAINT alertas_unico UNIQUE (perfil_id, edital_id, canal)
);
-- Índice parcial: só os pendentes, que é o que o job de envio procura.
CREATE INDEX alertas_pendentes_idx ON alertas (criado_em) WHERE status = 'pendente';

-- Down Migration

DROP TABLE IF EXISTS alertas;
DROP TABLE IF EXISTS perfis;
DROP TABLE IF EXISTS usuarios;
