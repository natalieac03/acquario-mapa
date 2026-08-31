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

## Produção

Não versione o `.duckdb` no Git. No Railway, coloque `acquario_rs.duckdb` e
`final_status.json` em um volume persistente e configure o caminho absoluto na
variável `TRANSFEREGOV_DUCKDB_PATH`. Cada processo abre conexões read-only; não
permita que outro processo reconstrua ou sobrescreva o arquivo em uso.
