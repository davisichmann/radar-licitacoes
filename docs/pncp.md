# API do PNCP: o que aprendemos

Documentação oficial (Swagger): https://pncp.gov.br/api/consulta/swagger-ui/index.html

A API é pública e não precisa de chave.

## Endpoints que vamos usar

| Endpoint                                                                                                                      | Para quê                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `GET /api/consulta/v1/contratacoes/publicacao?dataInicial=AAAAMMDD&dataFinal=AAAAMMDD&codigoModalidadeContratacao=N&pagina=1` | Editais **publicados** num período. A modalidade é obrigatória, então é preciso uma chamada por modalidade. |
| `GET /api/consulta/v1/contratacoes/proposta?dataFinal=AAAAMMDD&pagina=1`                                                      | Editais com **proposta ainda aberta** até a data informada.                                                 |
| `GET /api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{sequencial}/itens`                                                             | Itens de um edital (descrição, quantidade, valor unitário, ME/EPP).                                         |
| `GET /api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{sequencial}/arquivos`                                                          | PDFs do edital e anexos.                                                                                    |

Paginação: a resposta traz `totalRegistros`, `totalPaginas` e `paginasRestantes`.

## Volume

Medido em dez/2026: **~1.250 pregões eletrônicos publicados em um único dia** e **~19.800 editais com proposta aberta**. Uma pessoa não dá conta de acompanhar isso, e é exatamente o problema que o produto resolve.

## Pegadinhas

1. **O edital não tem CNAE.** Nem o edital nem os itens trazem CNAE, e o código de catálogo (CATMAT/CATSER/NCM) quase sempre vem `null`. O filtro por CNAE vai precisar de uma tradução de CNAE para palavras-chave, feita por nós.
2. **`tamanhoPagina` alto quebra.** Com `tamanhoPagina=50` a API respondeu HTTP 500; com 10 e 20 funcionou. O coletor precisa usar páginas pequenas e tentar de novo quando der erro.
3. **As datas vêm sem fuso** (`"2026-12-18T08:00:01"`). Estão no horário de Brasília, então é preciso converter ao gravar em `timestamptz`.
4. **Cerca de 18% sem valor estimado** (`null` ou `0`, quando o orçamento é sigiloso). O filtro por faixa de valor precisa decidir o que fazer com esses casos.
5. **Editais mudam depois de publicados.** A situação pode virar "Suspensa" ou "Revogada", e o prazo pode ser alterado. Use `dataAtualizacao` e faça upsert pelo `numeroControlePNCP`.
6. **Ouro para pequenas empresas:** nos itens, `tipoBeneficioNome: "Participação exclusiva para ME/EPP"`.

Exemplo real de resposta: [`apps/api/test/fixtures/pncp-contratacao.json`](../apps/api/test/fixtures/pncp-contratacao.json)

## Aprendido na coleta e na busca

7. **Limite de requisições:** depois de ~10 chamadas seguidas a API responde **429**, sem `Retry-After`. O coletor espera 1s entre chamadas e, no 429, espera 15s, 30s, 60s...
8. **`tamanhoPagina`:** em `/contratacoes/publicacao`, 50 funciona e 100 devolve **400**. (Em `/proposta`, 50 chegou a dar 500.)
9. **Sem resultados = 204**, sem corpo, e não uma lista vazia.
10. **Dispensa sem prazo não é oportunidade.** ~80% das dispensas vêm sem `dataEncerramentoProposta`: são "Ato que autoriza a Contratação Direta" (o fornecedor já foi escolhido, por exemplo um remédio por ordem judicial). Por isso a busca de "abertos" exige prazo no futuro.
11. **Volume de um dia útil (14/12/2026):** Dispensa ~2.760, Pregão eletrônico ~1.140, Inexigibilidade ~1.000, Concorrência eletrônica ~180, Credenciamento ~80.
