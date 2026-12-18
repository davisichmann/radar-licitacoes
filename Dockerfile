# Uma imagem só para a API (que também serve o site) e para o worker:
# muda apenas o comando de início de cada serviço.
#
#   docker build -t radar .
#   docker run --env-file .env -p 3333:3333 radar                                 # API + site
#   docker run --env-file .env radar node apps/api/dist/worker.js                 # worker
#   docker run --env-file .env radar node apps/api/dist/db/migrate.js             # migrações

# ---- Etapa 1: compila. Tem as ferramentas de build (TypeScript, Vite...). ----
FROM node:22-alpine AS build
WORKDIR /app
# Primeiro só os package.json: enquanto as dependências não mudarem, o Docker reaproveita
# esta camada do cache e o "npm ci" não roda de novo a cada build.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY tsconfig.base.json ./
COPY apps/api apps/api
COPY apps/web apps/web
RUN npm run build

# ---- Etapa 2: roda. Só o necessário: dependências de produção e o código compilado. ----
# Fica bem menor que a etapa 1 e sem ferramentas que um atacante poderia aproveitar.
FROM node:22-alpine AS producao
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --omit=dev --workspace apps/api && npm cache clean --force
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/api/migrations apps/api/migrations
COPY --from=build /app/apps/web/dist apps/web/dist
# Não roda como root: se alguém explorar uma falha da app, não ganha poder sobre o container.
USER node
EXPOSE 3333
CMD ["node", "apps/api/dist/server.js"]
