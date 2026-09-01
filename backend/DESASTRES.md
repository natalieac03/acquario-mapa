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

O warehouse entra na imagem do backend junto com o de emendas, cada um na sua
pasta — os dois publicam um `final_status.json` e cada código procura o seu ao
lado do próprio `.duckdb`:

```
backend/data/warehouse/emendas/acquario_rs.duckdb            + final_status.json
backend/data/warehouse/desastres/acquario_desastres_rs.duckdb + final_status.json
```

A pasta `backend/data/warehouse/` está fora do git; antes de buildar, copie os
arquivos publicados (sempre a partir do ponteiro `current`):

```bash
DES=/home/pc/Downloads/acquario-data/data/processed/desastres/atlas_rs/current/warehouse
mkdir -p backend/data/warehouse/desastres
cp "$DES/acquario_desastres_rs.duckdb" "$DES/final_status.json" backend/data/warehouse/desastres/
```

O `backend/Dockerfile` falha o build se qualquer um dos quatro arquivos faltar
e define `DESASTRES_DUCKDB_PATH=/app/data/warehouse/desastres/acquario_desastres_rs.duckdb`
como padrão da imagem; no Railway não é preciso configurar variável para o
produto aparecer. O caminho antigo de emendas (`/app/data/warehouse/acquario_rs.duckdb`)
segue válido por symlink, então a variável já configurada em produção não quebra.

## Verificação

```bash
cd backend
.venv/bin/pytest -q tests/test_desastres.py
.venv/bin/pytest -q
.venv/bin/ruff check app tests
```
