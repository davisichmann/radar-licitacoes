# Deploy: Railway + domínio próprio + Resend

Como o Radar roda em produção e como colocar no ar do zero.

**Dois caminhos:**

- **Site primeiro** (mais rápido): pule direto para a parte 3 (Railway), use o endereço grátis `*.up.railway.app`
  como `APP_URL` e **não** defina `SMTP_URL` nem `EMAIL_REMETENTE`. O site e a coleta funcionam; os alertas por
  e-mail ficam desligados (o worker avisa no log). Depois faça as partes 1 e 2, troque o `APP_URL` pelo domínio
  e acrescente as duas variáveis de e-mail.
- **Tudo de uma vez**: siga na ordem, porque cada parte depende da anterior.

## Como fica

```
                 seudominio.com.br (DNS na Cloudflare)
                          │
             ┌────────────┴─────────────┐
             ▼                          ▼
   Railway: serviço "web"        Resend (envio de e-mail)
   API + site na mesma porta            ▲
   node apps/api/dist/server.js         │ SMTP
             │                          │
             ▼                          │
   Railway: PostgreSQL ◄──── Railway: serviço "worker"
                              coleta de hora em hora + alertas às 7h
                              node apps/api/dist/worker.js
```

- **Uma imagem Docker** (o `Dockerfile` da raiz) para os dois serviços: muda só o comando de início.
- **Site e API no mesmo endereço**: a API responde em `/api/*`, e qualquer outra página devolve o site (React).
  Mesmo endereço = o cookie de sessão funciona sem CORS.
- **Migrações** rodam antes de cada deploy do serviço web (pre-deploy). Se uma migração falhar, a versão nova não entra no ar.
- Em produção, a API **se recusa a subir** se faltar configuração (`APP_URL` sem https, `SEGREDO` padrão,
  SMTP apontando para localhost...). A mensagem de erro aparece nos logs do deploy.

## 1. Domínio

1. Registre o domínio (ex.: no [Registro.br](https://registro.br), ~R$ 40/ano para `.com.br`).
2. Crie uma conta grátis na [Cloudflare](https://cloudflare.com), adicione o domínio e troque os
   servidores DNS no Registro.br pelos dois que a Cloudflare indicar. A propagação leva de minutos a algumas horas.

**Por que Cloudflare?** O Railway pede um registro `CNAME` para o domínio. No domínio "raiz"
(`seudominio.com.br`, sem `www`), o DNS do Registro.br não aceita `CNAME`; a Cloudflare aceita
(chama de _CNAME flattening_). Se preferir ficar no DNS do Registro.br, use um subdomínio, como `www.` ou `radar.`.

## 2. E-mail (Resend)

1. Crie a conta em [resend.com](https://resend.com) → **Domains** → **Add Domain** → seu domínio.
2. O Resend mostra registros DNS (SPF, DKIM e um MX de retorno). Crie cada um na Cloudflare, **com o proxy
   desligado** (nuvem cinza), e clique em **Verify**.
3. Crie também um registro de DMARC (recomendado pelo Gmail):
   `TXT` com nome `_dmarc` e valor `v=DMARC1; p=none;`.
4. **API Keys** → **Create API Key** com permissão _Sending access_. Guarde a chave (`re_...`): ela só aparece uma vez.

O que isso resolve: **SPF** diz quais servidores podem mandar e-mail pelo seu domínio, **DKIM** assina cada
e-mail e **DMARC** diz o que fazer quando a checagem falha. Sem eles, os alertas caem no spam (ou nem chegam).

## 3. Railway

1. Entre em [railway.com](https://railway.com) com a conta do GitHub e autorize o acesso ao repositório `radar-licitacoes`.
2. **New Project** → **Deploy from GitHub repo** → `radar-licitacoes`. Esse primeiro serviço será o **web**.
   Escolha a região mais perto (US East; o Railway não tem região no Brasil) e use a mesma para tudo.
3. No projeto: **+ New** → **Database** → **PostgreSQL**.

### Variáveis

Nos **dois serviços** (web e worker), em **Variables → Raw Editor**, cole as variáveis abaixo (o mesmo conteúdo nos dois):

| Variável          | Valor                                                                               |
| ----------------- | ----------------------------------------------------------------------------------- |
| `NODE_ENV`        | `production`                                                                        |
| `DATABASE_URL`    | `${{Postgres.DATABASE_URL}}` (referência ao banco do próprio Railway)               |
| `APP_URL`         | `https://seudominio.com.br`                                                         |
| `SEGREDO`         | gere com `node -e "console.log(crypto.randomBytes(32).toString('base64url'))"`      |
| `SMTP_URL`        | `smtps://resend:SUA_CHAVE_re_...@smtp.resend.com:465` (sem ela: alertas desligados) |
| `EMAIL_REMETENTE` | `Radar de Licitações <alertas@seudominio.com.br>` (só com `SMTP_URL`)               |

Opcionais (já têm padrão): `COLETA_CRON` (`15 * * * *`) e `ALERTAS_CRON` (`0 7 * * *`), em horário de Brasília.

> O `SEGREDO` assina os links de descadastro dos e-mails. Se ele mudar, os links dos e-mails já enviados param de funcionar. Não o troque sem motivo e nunca o coloque no git.

### Serviço web

Em **Settings** do serviço:

- **Source → Branch**: `main`. Enquanto os PRs não entram na main, dá para testar apontando para `feat/deploy`.
- **Build**: o Railway encontra o `Dockerfile` sozinho.
- **Deploy → Custom Start Command**: `node apps/api/dist/server.js`
- **Deploy → Pre-deploy Command**: `node apps/api/dist/db/migrate.js`
- **Deploy → Healthcheck Path**: `/api/health`. O Railway só troca a versão quando a nova responde ok.
- **Networking → Custom Domain**: `seudominio.com.br`. O Railway mostra um `CNAME` (e um `TXT` de verificação):
  crie-os na Cloudflare **com o proxy desligado**, para o Railway conseguir emitir o certificado HTTPS.

### Serviço worker

**+ New** → **GitHub Repo** → o mesmo repositório. Em **Settings**:

- **Branch**: a mesma do web.
- **Custom Start Command**: `node apps/api/dist/worker.js`
- Sem pre-deploy (as migrações já rodam no web), sem healthcheck e sem domínio: o worker não recebe requisições.

> Por que não usar o `railway.json`? Esse formato (config as code) foi descontinuado pelo Railway e para de valer
> para serviços antigos em 2027. As configurações acima ficam no painel.

## 4. Primeira carga

O worker já coleta ontem e hoje assim que sobe. Falta a lista de CNAEs (uma vez) e, se quiser, editais de dias anteriores.
Com o [Railway CLI](https://docs.railway.com/guides/cli) (`npm i -g @railway/cli`, depois `railway login` e `railway link`):

```bash
railway ssh --service worker
# dentro do container:
node apps/api/dist/scripts/importar-cnaes.js
node apps/api/dist/scripts/coletar.js 2026-12-10 2026-12-16
```

Se o `railway ssh` não estiver disponível na sua conta: troque por um momento o _Start Command_ do worker
por `node apps/api/dist/scripts/importar-cnaes.js`, espere o deploy terminar (veja o log) e volte o comando original.

## 5. Checklist depois do deploy

- [ ] `https://seudominio.com.br/api/health` responde `{"status":"ok","db":"up"}`
- [ ] O site abre com cadeado (HTTPS) e a busca mostra editais
- [ ] Criar conta, entrar e criar um perfil funcionam
- [ ] Rodar os alertas na hora (`railway ssh --service worker` e depois `node apps/api/dist/scripts/alertas.js`)
      e conferir o e-mail. No Gmail, use "Mostrar original" e veja **SPF: PASS**, **DKIM: PASS** e **DMARC: PASS**
- [ ] O link "Não quero mais receber" do e-mail funciona
- [ ] Os logs do worker mostram `worker iniciado` com a próxima coleta e os próximos alertas

## Problemas comuns

| Sintoma                                            | Causa provável                                                                            |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Deploy falha com "Variáveis de ambiente inválidas" | Falta ou está errada a variável citada na mensagem (veja a tabela acima)                  |
| Deploy falha no pre-deploy                         | Migração com erro; o log mostra qual. A versão antiga continua no ar                      |
| Healthcheck falha                                  | API não conectou no banco: confira `DATABASE_URL` e se o Postgres está na mesma região    |
| E-mail não chega / vai para spam                   | Domínio ainda não verificado no Resend, ou registros DNS com o proxy da Cloudflare ligado |
| Login funciona e "desloga" sozinho                 | `APP_URL` diferente do endereço aberto no navegador (cookie de outro domínio)             |

## Custos aproximados (dez/2026)

- Railway: plano Hobby, US$ 5/mês com US$ 5 de uso incluso. Web, worker e Postgres pequenos ficam perto disso.
- Resend: grátis até 3.000 e-mails/mês (100/dia).
- Domínio `.com.br`: ~R$ 40/ano. Cloudflare: grátis.
