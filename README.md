# Radar de Licitações

Coleta editais do PNCP, filtra pelo perfil da empresa e envia alertas.

## Rodando localmente

Pré-requisitos: Node 22+, Docker Desktop aberto.

```bash
npm install
cp .env.example .env     # só na primeira vez
npm run db:up            # sobe o Postgres (porta 5433) e o Mailpit (e-mails de teste em :8025)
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
| `npm run alertas`                            | roda agora o job de alertas (no worker ele roda todo dia às 7h)                  |

## Estrutura

```
apps/api             Node + Fastify + PostgreSQL
apps/api/migrations  evolução do banco em SQL, em ordem
docs/                anotações de estudo (ex.: docs/pncp.md)
apps/web             React + Vite
```

## API

Todas as rotas ficam sob o prefixo `/api` (ex.: `GET /api/editais`), em desenvolvimento e em produção.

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
| `POST /alertas/descadastrar?t=`          | desliga os alertas por e-mail (link assinado dos e-mails; aceita o "um clique" do Gmail)                                                                                                                                                                         |

## Telas

| Endereço                      | O que tem                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `/`                           | busca de editais e painel de prazos                                                                           |
| `/entrar`, `/criar-conta`     | login e cadastro                                                                                              |
| `/perfis`                     | perfis salvos (exige login)                                                                                   |
| `/perfis/novo`, `/perfis/:id` | editor de perfil: CNAE com sugestões de palavras-chave, estados, modalidades, faixa de valor e prévia ao vivo |

## Alertas por e-mail

O worker (`npm run dev:worker`) roda os alertas uma vez por dia (`ALERTAS_CRON`, padrão 7h). Em duas fases:

1. **Casar:** para cada perfil ativo com alerta por e-mail, grava em `alertas` (status `pendente`) os editais abertos que casam e ainda não foram avisados. A regra é a mesma da busca e da prévia (`filtrosDoPerfil`).
2. **Enviar:** junta os pendentes por usuário e manda **um** e-mail por pessoa, com até 10 editais por perfil (os de prazo mais próximo) e um link para ver o resto no site.

Se o envio falhar, o alerta continua pendente e sai na execução seguinte (até 3 tentativas). Alertas cujo edital fechou, ou cujo perfil foi pausado, viram `descartado`. A restrição `UNIQUE (perfil_id, edital_id, canal)` garante que o mesmo edital nunca é avisado duas vezes.

Em desenvolvimento, os e-mails vão para o [Mailpit](http://localhost:8025): nada sai para a internet. Em produção, basta apontar `SMTP_URL` para um provedor (SES, Resend, Brevo...).

## Deploy

Produção roda no Railway, com domínio próprio e e-mail pelo Resend. Passo a passo em [docs/deploy.md](docs/deploy.md).

Para testar a imagem de produção localmente:

```bash
docker build -t radar .
docker run --env-file .env -p 3333:3333 radar   # site + API em http://localhost:3333
```

Com `NODE_ENV=production`, a API recusa subir sem `APP_URL` https, `SEGREDO`, `SMTP_URL` e `EMAIL_REMETENTE` de produção.

## Testes

Os testes usam um banco separado (`TEST_DATABASE_URL`, por padrão `radar_test`), criado e migrado automaticamente. Seus dados de desenvolvimento não são tocados.
