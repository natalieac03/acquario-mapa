# Acquário Mapa — inteligência territorial e eleitoral

Plataforma de análise territorial de um estado brasileiro: num mapa único,
reúne os municípios com eleitorado do TSE, indicadores socioeconômicos e
etários do IBGE, resultados eleitorais oficiais, leitura ideológica por
partido, votação por local de votação, emendas parlamentares (Transferegov),
um agente de perguntas sobre os dados e um módulo de cadastros de apoiadores
com minimização de dados pessoais.

- **Frontend:** React 19 + TypeScript + Vite, Google Maps.
- **Backend:** FastAPI + SQLAlchemy + Alembic, PostgreSQL (SQLite no dev).
- **Analítico:** warehouse DuckDB do Transferegov, somente leitura, gerado
  pelo projeto separado `acquario-data`.
- **Deploy:** Docker, com Caddy servindo SPA e API na mesma origem.

O estado e a candidatura atendidos não estão no código: vêm do `campanha.conf`,
aplicado por `scripts/aplicar_campanha.py`, que gera a configuração de cada
lado (TypeScript e Python).

---

## Sumário

1. [Estrutura do repositório](#estrutura-do-repositório)
2. [Rodar localmente](#rodar-localmente)
3. [Configuração](#configuração)
4. [Dados](#dados)
5. [Banco, usuários e perfis](#banco-usuários-e-perfis)
6. [Modos de acesso](#modos-de-acesso)
7. [Agente de perguntas](#agente-de-perguntas)
8. [Deploy](#deploy)
9. [Segurança e privacidade](#segurança-e-privacidade)
10. [Testes e qualidade](#testes-e-qualidade)
11. [Limites analíticos](#limites-analíticos)

---

## Estrutura do repositório

```
.
├── src/                    frontend (React)
│   ├── config/             estado.ts, campanha/candidata, publicDemo.ts
│   ├── data/               snapshots JSON + index.ts (único import, validado na carga)
│   ├── components/ hooks/ utils/ types/ auth/ services/
├── backend/                API FastAPI (imagem própria)
│   ├── app/                rotas, modelos, segurança, CLI, public_demo.py
│   ├── alembic/            migrações
│   ├── data/               cópias dos snapshots para o deploy (ver abaixo)
│   └── tests/              pytest
├── shared/                 contrato de ferramentas do agente (front + back)
├── scripts/                ETL em Python, utilitários e testes do frontend
│   ├── tests/              testes node (npm test) e fixtures sintéticos
│   └── dev/                harness visual de desenvolvimento
├── campanha.conf           estado + candidatura (único arquivo a editar)
├── gerar_dados.sh          baixa TSE/IBGE e gera todos os snapshots
├── compose.yaml            dev: Postgres + API
├── compose.prod.yaml       produção em servidor próprio (Postgres, API, Caddy)
├── Dockerfile, Caddyfile   imagem web para servidor próprio (TLS no Caddy)
└── Dockerfile.railway, Caddyfile.railway   imagem web atrás do proxy do Railway
```

---

## Rodar localmente

Requisitos: Node 22.6+ (testado no 24), Python 3.11+ (os scripts usam `datetime.UTC`).

### Backend

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
cp ../.env.example .env        # e ajuste; para SQLite:
                               # DATABASE_URL=sqlite:///./acqr_dev.db
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload --port 8000
```

Depois, [carregue os dados e crie um usuário](#banco-usuários-e-perfis).
Documentação interativa em `http://localhost:8000/docs` (`DOCS_ENABLED=true`).

Alternativa com Docker (Postgres + API, `src/data` montado em `/data`):

```bash
docker compose up -d db api
```

### Frontend

```bash
npm install
cp .env.example .env.local     # informe VITE_GOOGLE_MAPS_API_KEY
npm run dev                    # http://localhost:5173, /api vai para :8000
```

A chave do Google Maps precisa de Maps JavaScript API, Places API e Geocoding
API. Ela **fica visível** no bundle (é inerente ao Maps JS): restrinja por
referenciador HTTP, limite às três APIs e defina cota diária.

---

## Configuração

Um único `.env` na raiz serve ao Vite (variáveis `VITE_*`) e ao Compose; o
backend lê `backend/.env`. Variáveis `VITE_*` são gravadas no bundle **na hora
do build**: trocar exige rebuild da imagem `web`.

### Frontend (`VITE_*`)

| Variável | Padrão | O que faz |
|---|---|---|
| `VITE_GOOGLE_MAPS_API_KEY` | — | obrigatória |
| `VITE_GOOGLE_MAPS_MAP_ID` | `DEMO_MAP_ID` | estilo do mapa |
| `VITE_API_BASE_URL` | `/api/v1` | base da API |
| `VITE_AUTH_REQUIRED` | `true` | `false` pula o login (par do `AUTH_REQUIRED`) |
| `VITE_PUBLIC_DEMO` | `false` | vitrine pública (par do `PUBLIC_DEMO`) |
| `VITE_REGISTRATIONS_MODE` | `synthetic-demo` | `api` persiste cadastros no banco |
| `VITE_DEMO_EMAIL` | vazio | com valor, a tela de login pede só a senha |

### Backend

| Variável | Padrão | O que faz |
|---|---|---|
| `APP_ENV` | `development` | `production` liga as travas abaixo |
| `DATABASE_URL` | SQLite local | PostgreSQL em produção |
| `SESSION_SECRET` | dev | ≥ 48 caracteres aleatórios em produção (`openssl rand -hex 32`) |
| `SESSION_HOURS` | `8` | validade da sessão |
| `COOKIE_SECURE` / `COOKIE_SAMESITE` / `COOKIE_DOMAIN` | `false` / `lax` / vazio | cookie de sessão |
| `CORS_ORIGINS` | localhost:5173 | vazio em produção (mesma origem) |
| `ALLOWED_HOSTS` | localhost | hosts públicos exatos em produção |
| `DOCS_ENABLED` | `true` | `/docs`; desligue em produção |
| `LOGIN_MAX_ATTEMPTS` / `LOGIN_WINDOW_MINUTES` | `5` / `15` | limite de login por IP + e-mail |
| `AUTH_REQUIRED` | `true` | ver [Modos de acesso](#modos-de-acesso) |
| `ALLOW_OPEN_INSTANCE` | `false` | em produção, única forma de aceitar `AUTH_REQUIRED=false` |
| `PUBLIC_DEMO` | `false` | ver [Modos de acesso](#modos-de-acesso) |
| `REGISTRATION_HMAC_KEY` | vazio | chave do HMAC da referência externa dos cadastros (ver [Privacidade](#segurança-e-privacidade)) |
| `TRANSFEREGOV_DUCKDB_PATH` | vazio | caminho do `acquario_go.duckdb` |
| `TRANSFEREGOV_REQUIRE_APPROVED` | `true` | exige `final_status.json` aprovado ao lado |
| `OPENROUTER_API_KEY` etc. | vazio | ver [Agente](#agente-de-perguntas) |
| `FORWARDED_ALLOW_IPS` | `127.0.0.1` | proxy confiável para o uvicorn (ver Deploy) |

Com `APP_ENV=production` a API **se recusa a subir** com SQLite, segredo
fraco ou de exemplo (`SESSION_SECRET` e, se definida, `REGISTRATION_HMAC_KEY`),
cookie inseguro, CORS com `*`, `ALLOWED_HOSTS` aberto ou `AUTH_REQUIRED=false`
sem `ALLOW_OPEN_INSTANCE=true`.

---

## Dados

Todo dado é público, oficial e agregado; nenhuma informação individual de
eleitor é usada.

| Fonte | Uso |
|---|---|
| TSE — perfil do eleitorado | eleitorado por município |
| TSE — votação por seção | histórico e recorte por local de votação |
| TSE — votação por partido/município | eleições municipais |
| TSE — eleitorado por local de votação | endereço, bairro e coordenada dos locais |
| IBGE — malhas e API de pesquisas | polígonos e indicadores socioeconômicos |
| IBGE — Censo 2022 (tabelas 9514 e 9542) | estrutura etária e alfabetização |
| ABCP — survey de especialistas | notas ideológicas dos partidos (com DOI) |
| Transferegov | emendas, propostas e convênios (via warehouse DuckDB) |
| ViaCEP e Google Places | busca de CEP, bairro e endereço |

### Estado atendido

"Que estado é este" (sigla, código IBGE, municípios, capital, caixas
geográficas, faixas de CEP) fica no bloco `ESTADO_*` do `campanha.conf`. O
aplicador gera `src/config/estado.ts`, `scripts/estado.py` e
`backend/app/estado.py`, e um teste compara os três. A contagem de municípios
é validação **dura**: uma base que não cubra exatamente esse número é
recusada. Trocar de estado exige regerar os dados (`bash gerar_dados.sh`).

### Candidatura em foco

Edite só o `campanha.conf` e aplique:

```bash
python3 scripts/aplicar_campanha.py            # aplica
python3 scripts/aplicar_campanha.py --conferir # só confere (um teste do backend roda isto)
```

Ele gera `src/config/candidata.ts`, `backend/app/candidata.py`,
`shared/agent-tools.json` (+ cópia em `backend/data/`), o título do
`index.html`, os três arquivos de estado e o snapshot
`src/data/candidato/candidata-principal.json`
(pelo ETL `scripts/process_candidato_foco.py`, ou copiando um snapshot pronto
via `CANDIDATA_SNAPSHOT`). Arquivos gerados não devem ser editados à mão.
Homônimos nunca são somados: o ETL para e exige `CANDIDATA_PARTIDO_TSE` ou
`CANDIDATA_SQ`.

### Gerar os snapshots

```bash
bash gerar_dados.sh            # retoma downloads; ~3 GB em dados_tse/ (fora do git)
```

Passos: base territorial (eleitorado + IBGE) → votação por seção (camada
Locais, em `src/data/polling/places-<uf>.json` + `votes-<pleito>.json`) → trajetória da candidatura → histórico de Presidente/Governador →
eleições municipais → Censo (idade e alfabetização) → verificação e **cópia
para `backend/data/`**. Cada processador valida cobertura, fechamento de
totais e registra o SHA-256 das entradas. Camadas sem dado aparecem
desabilitadas com explicação, e os testes que dependem delas se declaram
pulados.

Utilitários em `scripts/`:

| Comando | Para quê |
|---|---|
| `python3 scripts/ajustar_anos.py` | mostra o que já foi gerado; `--remover-anos` tira anos do histórico |
| `bash scripts/colocar_pacote.sh arquivo.zip` | põe um ZIP do TSE baixado à mão no lugar certo de `dados_tse/` |
| `python3 scripts/process_emendas_estaduais.py …` | prepara emendas estaduais de um parlamentar |

Duas regras do recorte por local de votação: o cadastro do TSE traz uma linha
por seção **por turno** (o índice seção → local é separado por turno), e o TSE
renumera seções entre eleições, então cada ano exige o
`--places-file ANO=CAMINHO` do próprio ano.

### Cópias em `backend/data`

No Railway o serviço `api` tem Root Directory `backend/`, então `src/data/` e
`shared/` não entram na imagem. Por isso `backend/data/` guarda cópias dos
snapshots e do contrato do agente. A lista de arquivos e a cópia moram num
script só (o `gerar_dados.sh` já o chama no fim):

```bash
python3 scripts/sincronizar_snapshots.py            # copia e grava backend/data/manifest.json
python3 scripts/sincronizar_snapshots.py --conferir # só confere; sai 1 se divergir
```

Ele recusa sobrescrever uma cópia com dado por um placeholder `"pendente"`. Um
teste (`scripts/tests/snapshotsCoerentes.test.ts`) reprova a suíte se qualquer
arquivo comum entre `src/data`, `shared/` e `backend/data` divergir, se o
manifesto estiver desatualizado, ou se a camada de locais
(`src/data/polling/places-<uf>.json`) tiver sido gerada sobre outro
`electorate.json`.

### Transferegov

A API lê o warehouse `acquario_go.duckdb` gerado pelo projeto `acquario-data`
(repositório separado), em modo somente leitura. O `final_status.json` precisa
estar ao lado do `.duckdb`. Aponte sempre para o ponteiro `current` do
`acquario-data`, nunca para um run específico:

```env
TRANSFEREGOV_DUCKDB_PATH=/caminho/para/warehouse/acquario_go.duckdb
```

Não versione o `.duckdb`. Em produção, coloque-o num volume persistente. Erro
inesperado numa consulta devolve só "Erro interno ao consultar o warehouse"
com o código da requisição (o mesmo do cabeçalho `X-Request-ID`); o traceback
fica no log do backend, na linha com esse código.

---

## Banco, usuários e perfis

Migrações aplicam sozinhas no boot (`start.sh` roda `alembic upgrade head`).
Carga dos dados e primeiro usuário (no dev, a partir de `backend/`):

```bash
.venv/bin/python -m app.cli seed-municipalities    --file data/electorate.json
.venv/bin/python -m app.cli import-ibge-indicators --file data/socioeconomic.json
.venv/bin/python -m app.cli import-tse-history     --file data/election-history.json
.venv/bin/python -m app.cli import-party-spectrum  --file data/party-spectrum.json
.venv/bin/python -m app.cli create-user --email voce@exemplo.org --name "Seu Nome" --role admin
```

Os caminhos `data/...` valem também dentro da imagem da API (`/app/data`), em
qualquer deploy. A senha é pedida no terminal; sem prompt, use
`--password-env NOME_DA_VARIAVEL`. Outros comandos: `create-admin`,
`set-password --email …`, `purge-sessions`, `purge-registrations [--dry-run]`
(ver [Privacidade](#segurança-e-privacidade)), `import-registration-demo --file
../src/data/campaign-registrations-demo.json` (só aceita base marcada como
sintética).

| Perfil | Mapa e dados | Cadastros: agregado | Cadastros: listagem individual | Cadastros: escrita | Cargas | Usuários e auditoria |
|---|---|---|---|---|---|---|
| `admin` | sim | sim | sim, auditada | cria, edita, importa | sim | sim |
| `coordinator` | sim | sim | sim, auditada | cria, edita, importa | sim | não |
| `analyst` | sim | sim | não (403) | não | sim | não |
| `field` | sim | sim | não (403) | cria, edita | não | não |

---

## Modos de acesso

| Modo | Backend | Frontend | Para quê |
|---|---|---|---|
| Normal | `AUTH_REQUIRED=true` | `VITE_AUTH_REQUIRED=true` | uso real, com login |
| Demonstração local | `AUTH_REQUIRED=false` | `VITE_AUTH_REQUIRED=false` | apresentação rápida, só em ambiente controlado |
| Vitrine pública | `PUBLIC_DEMO=true` | `VITE_PUBLIC_DEMO=true` | portfólio, aberto na internet |

Cada par precisa ter o mesmo valor nos dois lados.

**Demonstração local** (`AUTH_REQUIRED=false`): toda requisição vale como o
usuário `demonstracao@local`, perfil `coordinator`, criado no banco. Vê tudo e
**escreve em cadastros**. Nunca deixe exposto na internet: com
`APP_ENV=production` a API recusa subir assim, a menos que
`ALLOW_OPEN_INSTANCE=true` declare que é de propósito. **Vitrine pública não é
isto, é `PUBLIC_DEMO`** (abaixo).

**Vitrine pública** (`PUBLIC_DEMO=true`): não existe usuário. A API responde só
a uma **allowlist explícita** de rotas em `backend/app/public_demo.py` e
devolve 403 em todo o resto, inclusive em rotas criadas depois.

| Abre sem login | Fecha com 403 |
|---|---|
| `/health/*`, municípios, indicadores, eleições, espectro e Transferegov (só GET) | `/registrations/*`, leitura e escrita |
| `GET /agent/status`, `POST /agent/chat` (limite por IP) | `/auth/*` (inclusive login), `/users`, `/audit`, `/imports` e qualquer outra escrita |

No frontend somem login, menu de usuário, as abas Cadastros, Anúncios e Redes
e a camada de cadastros; aparece o aviso "Demonstração pública · dados
oficiais". O agente continua, sem base de cadastros. `PUBLIC_DEMO=true` com
`AUTH_REQUIRED=false` impede a API de subir. Para mudar a allowlist, altere
`public_demo.py` **e** a cópia literal em `backend/tests/test_public_demo.py`
(o teste quebra de propósito se só uma mudar).

---

## Agente de perguntas

Relé sem estado para o OpenRouter: o modelo só escolhe qual consulta chamar
(tool calling) e quem calcula é o frontend, com os mesmos motores que desenham
o mapa. O servidor monta system prompt, modelo, temperatura e ferramentas; o
cliente só manda `{"messages": [...]}` (papel `system` → 400; campo extra →
422). A chave nunca vai para o bundle, para resposta ou para log.

| Variável | Padrão | O que faz |
|---|---|---|
| `OPENROUTER_API_KEY` | vazio | liga o agente; sem ela `/agent/chat` responde 503 e o botão some |
| `AGENT_MODEL` | `google/gemini-3.6-flash` | qualquer modelo com tool calling |
| `AGENT_MAX_MESSAGES` / `AGENT_MAX_CHARS` | `40` / `60000` | acima disso a conversa é cortada pelo início |
| `AGENT_MAX_OUTPUT_TOKENS` / `AGENT_TIMEOUT_SECONDS` | `1024` / `30` | custo e espera por chamada |
| `AGENT_MAX_REQUESTS` / `AGENT_WINDOW_MINUTES` | `20` / `10` | limite **por usuário** (modo normal) |
| `PUBLIC_DEMO_AGENT_MAX_REQUESTS` / `..._WINDOW_MINUTES` | `30` / `60` | limite **por IP** na vitrine |
| `AGENT_DAILY_MAX_REQUESTS` | `500` | teto **global** por dia (UTC), somando todos; estourou, 503 até a virada |

Uma pergunta custa de 1 a 6 chamadas (rodadas de tool calling). Só conta para
os limites o que iria de fato ao OpenRouter: pedido inválido não gasta cota.
Os limites moram na memória do processo (zeram no restart); para teto de gasto
rígido, configure limite de crédito na própria chave do OpenRouter.

O contrato de ferramentas vem de `shared/agent-tools.json` (gerado a partir de
`shared/agent-tools.template.json` pelo `aplicar_campanha.py`); o backend
procura primeiro ali e depois em `backend/data/agent-tools.json`, e guarda o
contrato validado em memória (lido uma vez por processo; o deploy reinicia e
relê). Sem nenhum dos dois, ou com `schemaVersion` diferente de 1, responde 503.

---

## Deploy

Nos dois cenários a SPA e a API respondem na **mesma origem**: isso elimina o
CORS e permite cookie `SameSite=lax`, fechando o login CSRF que domínios
separados abririam. O uvicorn roda com `--workers 1` de propósito: os
limitadores de login e do agente são por processo.

### Servidor próprio (`compose.prod.yaml`)

Três contêineres: `db` (Postgres 16, sem porta publicada), `api` e `web`
(Caddy com TLS automático, SPA em `/srv`, proxy de `/api/*` e `/health/*`).

```bash
cp .env.production.example .env.production
# já vem com os valores seguros (login obrigatório, cookie seguro, /docs
# desligado); preencha domínio, senha do banco, SESSION_SECRET, a chave do
# Google Maps e, em instalação nova, REGISTRATION_HMAC_KEY. A API não sobe
# com os placeholders.
docker compose -f compose.prod.yaml --env-file .env.production up -d --build
docker compose -f compose.prod.yaml --env-file .env.production exec api \
  python -m app.cli seed-municipalities --file data/electorate.json   # e os demais
```

`FORWARDED_ALLOW_IPS` recebe o IP exato do Caddy (`172.28.0.10`), nunca `*`:
com `*` qualquer cliente forjaria `X-Forwarded-For`. O agente lê
`OPENROUTER_API_KEY` e `AGENT_MODEL` do `.env.production`. O Transferegov
**não** vem ligado neste compose: monte o diretório do warehouse como volume
somente leitura no serviço `api` e defina `TRANSFEREGOV_DUCKDB_PATH` com o
caminho dentro do contêiner. Não há backup automático do Postgres: agende
`pg_dump` antes de entrar dado real.

### Railway

Três serviços: Postgres gerenciado, `api` e `web`.

1. `railway link` e `railway add --database postgres`.
2. Crie `api` e `web` a partir do repositório (`railway add --repo …`, duas
   vezes, com esses nomes exatos).
3. No painel, Settings → Build: `api` com Root Directory `backend`; `web` com
   Root Directory `/` e Dockerfile Path **`Dockerfile.railway`** (o
   `Dockerfile` comum tenta emitir certificado e não sobe atrás do proxy).
4. Variáveis (uma por comando):

   ```bash
   railway variable set --service api APP_ENV=production
   railway variable set --service api DATABASE_URL='${{Postgres.DATABASE_URL}}'
   railway variable set --service api SESSION_SECRET="$(openssl rand -hex 32)"
   railway variable set --service api COOKIE_SECURE=true
   railway variable set --service api DOCS_ENABLED=false
   railway variable set --service api PORT=8000
   railway variable set --service api CORS_ORIGINS=""
   railway variable set --service api ALLOWED_HOSTS='${{web.RAILWAY_PUBLIC_DOMAIN}}'
   railway variable set --service api FORWARDED_ALLOW_IPS="*"
   railway variable set --service api OPENROUTER_API_KEY="sua_chave"     # opcional
   # Instalação nova: chave própria do HMAC dos cadastros. Base existente: não defina.
   railway variable set --service api REGISTRATION_HMAC_KEY="$(openssl rand -hex 32)"

   railway variable set --service web VITE_GOOGLE_MAPS_API_KEY="sua_chave"
   railway variable set --service web VITE_API_BASE_URL=/api/v1
   railway variable set --service web VITE_REGISTRATIONS_MODE=api
   railway variable set --service web API_UPSTREAM='${{api.RAILWAY_PRIVATE_DOMAIN}}:8000'
   ```

   A porta do `API_UPSTREAM` precisa bater com o `PORT` do `api`.

   `FORWARDED_ALLOW_IPS="*"` é seguro aqui porque o `api` não tem domínio
   público: só o `web` fala com ele, pela rede privada.
5. `railway domain --service web` (só o `web` ganha domínio).
6. Push no `main` faz deploy; ou `railway up --service api|web`.
7. Carga dos dados: `railway ssh --service api -- python -m app.cli seed-municipalities --file data/electorate.json` (e os demais).

Para a **vitrine pública**, acrescente `PUBLIC_DEMO=true` no `api` e
`VITE_PUBLIC_DEMO=true` no `web`, e rode `railway up --service web`.

**Confira o IP real depois do deploy.** O limite do agente por IP depende de o
Caddy saber o IP do visitante. O `Caddyfile.railway` confia nas faixas
privadas e em `100.64.0.0/10` como borda do Railway. Faça uma pergunta ao
agente e veja `railway logs --service web | grep /api/v1/agent/chat | tail -1`:
se `request.client_ip` for o seu IP público, está certo; se for um IP interno
igual para todos, acrescente a faixa da borda em `trusted_proxies` (até lá, o
limite vale para todos juntos).

### Verificação

```bash
curl -sI https://SEU-DOMINIO/          # 200, HTML
curl -sI https://SEU-DOMINIO/docs      # 404 (o Caddy bloqueia /docs, /redoc, /openapi.json)
curl -s  https://SEU-DOMINIO/health/ready
```

A CSP vai em `Content-Security-Policy-Report-Only`: rode alguns dias, confira
o console do navegador e só então renomeie o cabeçalho para bloquear.

---

## Segurança e privacidade

- Sessão por cookie `HttpOnly` com token opaco; o banco guarda só o HMAC.
- CSRF por duplo envio, conferido também contra o estado do servidor.
- Senhas com Argon2; login sem oráculo de enumeração de usuário.
- Quatro perfis, trilha de auditoria e registro das cargas com SHA-256.
- Cadastros de apoiadores com minimização estrutural: sem nome, telefone, CPF
  ou intenção de voto; só cinco dígitos do CEP são persistidos; coordenadas
  arredondadas; referência externa vira HMAC.

Cadastros envolvem dado sensível sob a LGPD (art. 5º, II). As travas:

- **O mapa só recebe agregado.** O painel lê `GET /registrations/summary`
  (filtros de janela, fonte e status na URL), contado com `GROUP BY` no banco.
  Município com 1 a 4 cadastros sai com contagem `null` (e entra em
  `suppressed_municipality_count`); bairro abaixo de 5 nem aparece. Nenhum
  registro individual vai para o navegador — nem para o agente, que usa o mesmo
  resumo.
- **Listagem individual** (`GET /registrations`): só `admin` e `coordinator`,
  no máximo 1.000 por página, e cada leitura grava `registration.list_viewed`
  na auditoria com os filtros e a quantidade devolvida.
- **Chave do HMAC** (`REGISTRATION_HMAC_KEY`): separa a deduplicação dos
  cadastros do segredo de sessão. **Instalação nova: defina** (48+ caracteres,
  `openssl rand -hex 32`). Base que já existe: **deixe vazia** — os hashes
  gravados usaram o `SESSION_SECRET`, HMAC não se recalcula, e trocar a chave
  quebraria a deduplicação; nesse caso a API usa o `SESSION_SECRET` e avisa no
  log. Nunca troque essa chave depois de ter cadastros.
- **Expurgo por retenção**: `python -m app.cli purge-registrations` apaga os
  cadastros com `retention_until` vencido e os revogados há mais de 30 dias, e
  grava `system.registrations_purged` com as quantidades. `--dry-run` só conta.
  Agende uma vez por dia:
  - servidor próprio (crontab do host):
    `0 3 * * * cd /caminho/acquario-mapa && docker compose -f compose.prod.yaml --env-file .env.production exec -T api python -m app.cli purge-registrations`
  - Railway: crie um serviço a partir do mesmo repositório (Root Directory
    `backend`), com as mesmas variáveis do `api`, Start Command
    `python -m app.cli purge-registrations` e Cron Schedule `0 3 * * *` nas
    configurações do serviço. Confira a primeira execução nos logs dele.

**Nunca versione segredos**: `.env` e `backend/.env` estão no `.gitignore`; os
`.env.example` devem ter só placeholders.

---

## Testes e qualidade

```bash
npm run check                          # oxlint + testes node + build
npx tsc -b && npx oxlint && npm test   # separadamente
cd backend && .venv/bin/python -m pytest && .venv/bin/ruff check app tests
```

Os testes do frontend ficam em `scripts/tests/*.test.ts` (node com
`--experimental-strip-types`); os que dependem de snapshot ausente se declaram
pulados. Os testes do agente pressupõem `OPENROUTER_API_KEY` **não**
exportada no shell.

---

## Limites analíticos

A plataforma descreve resultados apurados e dados demográficos oficiais. **Não
é projeção, intenção de voto nem pesquisa eleitoral.**

- As notas ideológicas medem a percepção de especialistas sobre o partido
  nacional, não o diretório municipal nem a candidatura.
- Em eleição municipal o rótulo partidário é fraco (coligação local, troca de
  legenda, candidatura personalista).
- O recorte por local de votação mede onde a pessoa vota, não onde mora.
- A penetração eleitoral pode passar de 100% (títulos não transferidos).
- Indicadores do TSE e do IBGE são municipais; escolher um CEP ou bairro não
  os transforma em dado daquele bairro.
- Município sem valor oficial fica em cinza, fora dos quintis, nunca vira zero.

Cada ressalva aparece na interface, junto do número a que se refere.
