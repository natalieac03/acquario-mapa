# Aplicar as correções

Dois diretórios, um por repositório. Copie o conteúdo por cima do repositório
correspondente — os caminhos internos batem com os do repositório.

## acquario-data/

```bash
cp -r acquario-data/* acquario-data/.env acquario-data/.env.example acquario-data/.gitignore /home/pc/Downloads/acquario-data/
cd /home/pc/Downloads/acquario-data
python -m pytest          # 27 testes (12 novos)
bash scripts/limpar_repositorio.sh   # remove ~38 MB de duplicatas, arquiva ~205 MB de staging
```

O warehouse já vem RECONSTRUÍDO no pacote
(`data/processed/.../warehouse/acquario_go.duckdb`, 32 MB): `core` agora é
materializado e o arquivo é portátil — pode ir para o volume do Railway como
está. O warehouse antigo da sua máquina pode ser apagado ou renomeado
(`warehouse-legado/`). Se preferir reconstruir você mesmo:

```bash
acquario-data build-warehouse transferegov \
  --run-dir data/processed/transferegov/go_definitivo/go-definitivo-20260820-1758 \
  --production --update-current
```

(é preciso mover/apagar o `warehouse/` antigo antes; o build nunca sobrescreve)

## acquario-mapa-backend/

```bash
cp -r acquario-mapa-backend/app acquario-mapa-backend/tests /home/pc/acquario-mapa/backend/
cp acquario-mapa-backend/.env /home/pc/acquario-mapa/backend/.env
cd /home/pc/acquario-mapa/backend && .venv/bin/python -m pytest tests/test_transferegov.py
```

## O que mudou (resumo)

| Problema | Correção |
|---|---|
| Caminho absoluto gravado dentro do .duckdb (api.propostas/convenios quebravam em deploy) | `core` materializado como tabelas; novo `rebind-warehouse` para as views de `source` |
| Operador `in` lido como `values` num motor e `value` no outro | Contrato único em `catalog/territory.py`; validado no `validate-config` |
| `zip(..., strict=False)` desalinhava as quality_rules no gate da auditoria | Spec amarrada à medição no momento em que ela nasce |
| Build reprovado assumia o nome definitivo do banco | Reprovou, não promove; staging descartado |
| Contagens `core_views=7` etc. escritas à mão | Contadas do `information_schema` |
| Gate comparava com literal `'GO'` | UFs derivadas das raízes do catálogo (pronto para o recorte nacional) |
| "Município" ambíguo (proponente × execução) | `territory.basis` obrigatório; colunas `uf_proponente`/`municipio_proponente`; `base_territorial` no resumo; `api.metadados` + rota `GET /transferegov/metadados` |
| Propostas sem código IBGE sumiam dos totais em silêncio | Aviso `PROPOSALS_WITHOUT_MUNICIPALITY` no gate (hoje: zero) |
| Backend apontava para run fixo; `TRANSFEREGOV_DUCKDB_PATH` duplicado no .env | Aponta para o ponteiro `current`; `--update-current` faz a troca atômica; rollback = trocar de volta |
| 38 MB de dicionários duplicados, árvore vazia, staging de 205 MB órfão | `scripts/limpar_repositorio.sh` (hash antes de apagar; idempotente) |
| `*.csv` no .gitignore engolia a evidência das auditorias | Exceções para `reports/`, `data/processed/` e `data/samples/` |

## Verificação feita antes da entrega

- 27/27 testes do acquario-data; ruff limpo em `src/` e `tests/`.
- Warehouse real reconstruído: APPROVED, 246 municípios, 56.089 propostas,
  R$ 3,53 bi pagos — mesmos totais de antes.
- Banco copiado para caminho estrangeiro: as cinco views de `api.*`
  respondem; `source` quebra até o rebind (comportamento esperado e testado).
- Backend exercitado contra o banco real em caminho de deploy:
  `/municipios?q=goi`, `/propostas?q=escola`, `/convenios` e `/metadados`
  respondendo com os nomes novos.
- `promote_current`: troca e rollback atômicos testados.
