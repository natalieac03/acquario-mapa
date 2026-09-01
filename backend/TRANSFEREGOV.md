# API Transferegov no Acquario

O módulo consulta o warehouse analítico DuckDB (`acquario_rs.duckdb` nesta
instalação) em modo somente leitura.
Usuários, sessões e dados operacionais continuam no PostgreSQL/Neon. O banco
analítico não é copiado para dentro do PostgreSQL e os CSVs RAW não são usados
pela API.

## Aplicar o patch

Na raiz do `acquario-mapa`:

```bash
python3 backend/scripts/aplicar_transferegov.py
cd backend
python -m pip install -r requirements-dev.txt
python -m compileall -q app tests
python -m pytest tests/test_transferegov.py
```

O aplicador é idempotente: pode ser executado novamente sem duplicar imports,
rotas, dependências ou variáveis.

## Conectar o banco local aprovado

O arquivo `final_status.json` precisa ficar ao lado do `.duckdb`:

```text
warehouse/
├── acquario_rs.duckdb
└── final_status.json
```

Você pode apontar diretamente para a execução gerada no projeto de dados. No
`.env` do backend:

```env
TRANSFEREGOV_DUCKDB_PATH=/home/pc/Downloads/acquario-data/data/processed/transferegov/rs_definitivo/current/warehouse-autoria-v2/acquario_rs.duckdb
TRANSFEREGOV_REQUIRE_APPROVED=true
```

Reinicie o Uvicorn depois de alterar o `.env`.

## Rotas

Todas exigem a mesma sessão autenticada do painel:

- `GET /api/v1/transferegov/status`
- `GET /api/v1/transferegov/resumo`
- `GET /api/v1/transferegov/municipios`
- `GET /api/v1/transferegov/municipios/{codigo_ibge}`
- `GET /api/v1/transferegov/propostas`
- `GET /api/v1/transferegov/convenios`

Listagens aceitam paginação. Municípios aceitam `q`, `sort_by` e `order`;
propostas aceitam `ibge_code`, `ano`, `situacao` e `q`; convênios aceitam
`ibge_code`, `ano` e `situacao`.

Exemplo após autenticar no painel:

```bash
curl -b cookies.txt \
  'http://localhost:8000/api/v1/transferegov/municipios?sort_by=valor_pago&order=desc&limit=20'
```

## Análise genérica por parlamentar

Rotas por `parlamentar_slug` (o slug que o warehouse grava em
`core.emendas_relacoes`), sem nome de pessoa em rota nenhuma. Todas recebem o
mesmo recorte: `ano_min`, `ano_max`, `uf`, `tipo_autoria`
(`todos|individual|coletiva` ou um `tipo_parlamentar`) e `metrica`
(`assinado|cadastrado`).

- `GET /api/v1/emendas/parlamentares` — ranking (`q`, `partido`, `ordenar`
  = `valor|execucao|propostas|municipios`, `order`, paginação; `medias` do recorte).
- `GET /api/v1/emendas/parlamentares/filtros` — partidos, tipos, UFs e anos que o dado oferece.
- `GET /api/v1/emendas/parlamentares/{slug}/resumo` — indicadores, posições (geral e entre individuais), médias, fonte.
- `GET /api/v1/emendas/parlamentares/{slug}/municipios` — ranking municipal (só `abrangencia_territorial = municipal`) e os demais registros à parte.
- `GET /api/v1/emendas/parlamentares/{slug}/evolucao` — por ano: cadastrado, assinado, desembolso atribuído, propostas.
- `GET /api/v1/emendas/parlamentares/{slug}/propostas` — grão emenda x proposta, com busca, filtros, paginação e teto de exportação.
- `GET /api/v1/emendas/parlamentares/{slug}/autoria` — autoria direta e emendas coletivas nas mesmas propostas (nunca somadas).
- `GET /api/v1/emendas/comparacao?a=&b=` — dois perfis no mesmo recorte.

Implementação em `app/emendas_parlamentares.py`: convênio, desembolso e o
peso da proposta são agregados por `id_proposta` ANTES do join com o grão da
emenda (sem fan-out); o desembolso é rateado pela participação da emenda na
proposta segundo a métrica escolhida, e o percentual de execução é
`desembolso_atribuido / valor_base`. Ausência (sem convênio, sem desembolso,
sem denominador) fica nula, nunca zero.

## Produção

Não versione o `.duckdb` no Git. Ele entra na imagem do backend a partir de
`backend/data/warehouse/emendas/` (fora do git), ao lado do seu
`final_status.json`; o produto de desastres fica em `backend/data/warehouse/desastres/`,
porque os dois publicam um arquivo de status com o mesmo nome (ver
`backend/Dockerfile`). O padrão da imagem é
`TRANSFEREGOV_DUCKDB_PATH=/app/data/warehouse/emendas/acquario_rs.duckdb`; o
caminho antigo, sem a subpasta, continua válido por symlink. Cada processo abre
conexões read-only; não permita que outro processo reconstrua ou sobrescreva o
arquivo em uso.
