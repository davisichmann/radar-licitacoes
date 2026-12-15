# Radar de Licitações

Coleta editais do PNCP, filtra pelo perfil da empresa e envia alertas.

## Rodando localmente

Pré-requisitos: Node 22+, Docker Desktop aberto.

```bash
npm install
cp .env.example .env     # só na primeira vez
npm run db:up            # sobe o Postgres no Docker (porta 5433)
npm run db:migrate       # cria/atualiza as tabelas
npm run dev              # API em :3333 e front em :5173
```

## Scripts (na raiz)

| Script               | O que faz                                                 |
| -------------------- | --------------------------------------------------------- |
| `npm run dev`        | API e front com recarga automática                        |
| `npm test`           | testes de todos os apps (o banco precisa estar no ar)     |
| `npm run lint`       | ESLint                                                    |
| `npm run typecheck`  | checagem de tipos do TypeScript                           |
| `npm run build`      | build de produção                                         |
| `npm run db:down`    | para o Postgres (os dados ficam no volume)                |
| `npm run db:migrate` | aplica as migrações pendentes (`-- down` desfaz a última) |

## Estrutura

```
apps/api             Node + Fastify + PostgreSQL
apps/api/migrations  evolução do banco em SQL, em ordem
docs/                anotações de estudo (ex.: docs/pncp.md)
apps/web             React + Vite
```
