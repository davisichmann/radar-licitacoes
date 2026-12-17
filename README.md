# Radar de Licitações

Coleta editais do PNCP, filtra pelo perfil da empresa e envia alertas.

## Rodando localmente

Pré-requisitos: Node 22+, Docker Desktop aberto.

```bash
npm install
cp .env.example .env     # só na primeira vez
npm run db:up            # sobe o Postgres no Docker (porta 5433)
npm run db:migrate       # cria/atualiza as tabelas
npm run cnaes:importar   # carrega a lista de CNAEs do IBGE (uma vez)
npm run dev              # API em :3333 e front em :5173
npm run coletar -- 2026-12-14   # traz os editais de um dia do PNCP
```

## Scripts (na raiz)

| Script                                       | O que faz                                                                        |
| -------------------------------------------- | -------------------------------------------------------------------------------- |
| `npm run dev`                                | API e front com recarga automática                                               |
| `npm test`                                   | testes de todos os apps (o banco precisa estar no ar)                            |
| `npm run lint`                               | ESLint                                                                           |
| `npm run typecheck`                          | checagem de tipos do TypeScript                                                  |
| `npm run build`                              | build de produção                                                                |
| `npm run db:down`                            | para o Postgres (os dados ficam no volume)                                       |
| `npm run db:migrate`                         | aplica as migrações pendentes (`-- down` desfaz a última)                        |
| `npm run coletar -- AAAA-MM-DD [AAAA-MM-DD]` | coleta manual do PNCP para um dia ou período                                     |
| `npm run dev:worker`                         | worker que coleta do PNCP de hora em hora                                        |
| `npm run cnaes:importar`                     | importa as 1.332 subclasses CNAE da API do IBGE, com sugestões de palavras-chave |

## Estrutura

```
apps/api             Node + Fastify + PostgreSQL
apps/api/migrations  evolução do banco em SQL, em ordem
docs/                anotações de estudo (ex.: docs/pncp.md)
apps/web             React + Vite
```

## API

| Endpoint                                 | O que faz                                                                                                                                                                                                                                                        |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                            | situação da API e do banco                                                                                                                                                                                                                                       |
| `GET /editais`                           | busca. Parâmetros: `q` (texto, aceita "frase exata" e -exclusão), `uf=PR,SC`, `modalidade=6,8`, `valorMin`, `valorMax`, `incluirSemValor` (padrão true), `abertos` (padrão true), `ordenar=relevancia\|prazo\|publicacao\|valor`, `pagina`, `porPagina` (até 50) |
| `GET /editais/:id`                       | detalhe de um edital                                                                                                                                                                                                                                             |
| `POST /auth/cadastro`                    | cria conta (`nome`, `email`, `senha` com 8+ caracteres) e já entra                                                                                                                                                                                               |
| `POST /auth/login` / `POST /auth/logout` | entra / sai (sessão em cookie `httpOnly`)                                                                                                                                                                                                                        |
| `GET /auth/eu`                           | usuário logado (401 se não houver sessão)                                                                                                                                                                                                                        |
| `GET /perfis` / `POST /perfis`           | lista / cria perfis do usuário logado (até 10)                                                                                                                                                                                                                   |
| `PUT /perfis/:id` / `DELETE /perfis/:id` | altera / exclui um perfil do usuário logado                                                                                                                                                                                                                      |
| `POST /perfis/previa`                    | editais abertos que casam com um perfil ainda não salvo (mesma regra dos alertas)                                                                                                                                                                                |
| `GET /cnaes?q=`                          | busca CNAE por texto ou código, com sugestões de palavras-chave                                                                                                                                                                                                  |

## Telas

| Endereço                      | O que tem                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `/`                           | busca de editais e painel de prazos                                                                           |
| `/entrar`, `/criar-conta`     | login e cadastro                                                                                              |
| `/perfis`                     | perfis salvos (exige login)                                                                                   |
| `/perfis/novo`, `/perfis/:id` | editor de perfil: CNAE com sugestões de palavras-chave, estados, modalidades, faixa de valor e prévia ao vivo |

## Testes

Os testes usam um banco separado (`TEST_DATABASE_URL`, por padrão `radar_test`), criado e migrado automaticamente. Seus dados de desenvolvimento não são tocados.
