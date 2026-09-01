# Produto de desastres

O backend consulta o warehouse publicado do Atlas RS diretamente, sempre com
uma conexão DuckDB nova e `read_only=True`. O produto é independente do
Transferegov: não usa `ATTACH`, caminho ou conexão compartilhada.

Configure no `.env` local (o caminho abaixo é apenas um placeholder):

```env
DESASTRES_DUCKDB_PATH=/dados/desastres/current/warehouse/acquario_desastres_rs.duckdb
DESASTRES_REQUIRE_APPROVED=true
```

O arquivo `final_status.json` deve estar ao lado do DuckDB, com `status`
`APPROVED` e `gate_error_count` zero. Se caminho, gate, views ou colunas não
forem válidos, somente `/api/v1/desastres/*` responde 503; o restante da API
continua disponível. As oito rotas autenticadas são `status`, `resumo`,
`serie`, `municipios`, `municipios/{codigo_ibge}`, `tipologias`, `grupos` e
`eventos`.

Cada linha é um registro municipal S2ID, não necessariamente um evento físico
independente. A API preserva `Registro`/`Reconhecido`, natural/não natural,
NULL/zero, códigos IBGE em string, datas ISO e valores monetários em strings
decimais. Municípios sem registro não são fabricados: a interface cruza os
495 presentes com os 497 polígonos oficiais e os exibe como “Sem dados”. A
validação do endpoint municipal é estrutural; o serviço não duplica um
cadastro territorial dentro do warehouse analítico.

## Docker e Railway

Em Compose, monte `${DESASTRES_DATA_DIR}` como `/data/desastres:ro` e configure
`DESASTRES_DUCKDB_PATH=/data/desastres/current/warehouse/acquario_desastres_rs.duckdb`.
Não há Compose nesta cópia, portanto nenhum caminho pessoal foi introduzido.

No Railway será necessário um volume persistente e um processo controlado de
publicação/rollback que atualize `current`. Download durante boot e upload do
warehouse não fazem parte desta integração.

## Verificação

```bash
cd backend
.venv/bin/pytest -q tests/test_desastres.py
.venv/bin/pytest -q
.venv/bin/ruff check app tests
```
