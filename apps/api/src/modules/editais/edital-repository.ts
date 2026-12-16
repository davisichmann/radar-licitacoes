import type { Queryable } from '../../db/queryable.js';
import type { EditalParaGravar } from './edital-mapper.js';

export type ResultadoUpsert = 'inserido' | 'atualizado' | 'inalterado';

/**
 * Upsert = "insere se não existe, atualiza se existe", numa única instrução atômica.
 *
 * - ON CONFLICT (numero_controle_pncp): se o edital já existe, em vez de dar erro, cai no UPDATE.
 * - WHERE ... < EXCLUDED...: só atualiza se o dado que chegou é mais novo que o gravado.
 *   Assim, rodar a coleta duas vezes não reescreve nada à toa.
 * - RETURNING (xmax = 0): truque do Postgres. xmax é 0 em linhas recém-inseridas,
 *   e diferente de 0 em linhas atualizadas. Se o WHERE barrar o UPDATE, não volta linha nenhuma.
 */
export async function upsertEdital(db: Queryable, e: EditalParaGravar): Promise<ResultadoUpsert> {
  const { rows } = await db.query<{ inserido: boolean }>(
    `INSERT INTO editais (
       numero_controle_pncp, orgao_cnpj, orgao_razao_social, orgao_esfera, ano_compra,
       sequencial_compra, unidade_nome, uf, municipio_nome, municipio_ibge,
       modalidade_id, modalidade_nome, situacao_id, situacao_nome, objeto,
       informacao_complementar, valor_estimado, srp, data_publicacao, data_abertura_proposta,
       data_encerramento_proposta, data_atualizacao_pncp, link_sistema_origem, payload
     ) VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
       $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24
     )
     ON CONFLICT (numero_controle_pncp) DO UPDATE SET
       orgao_razao_social         = EXCLUDED.orgao_razao_social,
       orgao_esfera               = EXCLUDED.orgao_esfera,
       unidade_nome               = EXCLUDED.unidade_nome,
       uf                         = EXCLUDED.uf,
       municipio_nome             = EXCLUDED.municipio_nome,
       municipio_ibge             = EXCLUDED.municipio_ibge,
       modalidade_id              = EXCLUDED.modalidade_id,
       modalidade_nome            = EXCLUDED.modalidade_nome,
       situacao_id                = EXCLUDED.situacao_id,
       situacao_nome              = EXCLUDED.situacao_nome,
       objeto                     = EXCLUDED.objeto,
       informacao_complementar    = EXCLUDED.informacao_complementar,
       valor_estimado             = EXCLUDED.valor_estimado,
       srp                        = EXCLUDED.srp,
       data_abertura_proposta     = EXCLUDED.data_abertura_proposta,
       data_encerramento_proposta = EXCLUDED.data_encerramento_proposta,
       data_atualizacao_pncp      = EXCLUDED.data_atualizacao_pncp,
       link_sistema_origem        = EXCLUDED.link_sistema_origem,
       payload                    = EXCLUDED.payload,
       atualizado_em              = now()
     WHERE editais.data_atualizacao_pncp < EXCLUDED.data_atualizacao_pncp
     RETURNING (xmax = 0) AS inserido`,
    [
      e.numeroControlePncp,
      e.orgaoCnpj,
      e.orgaoRazaoSocial,
      e.orgaoEsfera,
      e.anoCompra,
      e.sequencialCompra,
      e.unidadeNome,
      e.uf,
      e.municipioNome,
      e.municipioIbge,
      e.modalidadeId,
      e.modalidadeNome,
      e.situacaoId,
      e.situacaoNome,
      e.objeto,
      e.informacaoComplementar,
      e.valorEstimado,
      e.srp,
      e.dataPublicacao,
      e.dataAberturaProposta,
      e.dataEncerramentoProposta,
      e.dataAtualizacaoPncp,
      e.linkSistemaOrigem,
      JSON.stringify(e.payload),
    ],
  );

  const linha = rows[0];
  if (!linha) return 'inalterado';
  return linha.inserido ? 'inserido' : 'atualizado';
}
