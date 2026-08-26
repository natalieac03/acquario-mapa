# Painel coringa — pacote unificado, pós-revisão

Frontend + backend num pacote só, **curado por diff**: os 110 arquivos aqui
são exatamente os que mudaram ou nasceram em relação ao repositório que você
me mandou — nada que eu não toquei viaja junto, então o `cp -r` não reverte
edição sua em arquivo alheio. **Não contém `src/data`** nem `src/index.css`
(ver o passo do CSS abaixo).

## Aplicar

```bash
unzip -o painel-coringa.zip -d /tmp/p
cp -r /tmp/p/painel-coringa/{src,scripts,shared,backend} .
cp /tmp/p/painel-coringa/campanha.conf .

# CSS: anexar UMA vez. Se você já aplicou um pacote anterior, o bloco já
# está no seu index.css — confira antes:
grep -q "opportunities-nav__item" src/index.css \
  || cat src/opportunities-window.css >> src/index.css
rm src/opportunities-window.css

# snapshots gerados acompanham a renomeação (idempotente)
cd src/data && for f in *-go.json; do [ -e "$f" ] && mv "$f" "${f%-go.json}.json"; done; cd ../..

bash scripts/aplicar_campanha.sh
npx tsc -b && npm test && npm run build
cd backend && python -m pytest && cd ..
```

> `git diff` depois do `cp` é obrigatório desta vez: são 81 arquivos
> modificados, incluindo 15 painéis e o `schemas.py` do backend.

## O que esta revisão corrigiu (em resposta ao parecer técnico)

**Bug meu, confirmado.** `test_health.py` tinha `from app import candidata`
antes do `from __future__` — pytest morria na coleta. Corrigido; varri os
demais pontos onde inseri import e era o único.

**O backend validava o Rio Grande do Sul.** O schema de cadastros exigia CEP
começando com "9" e coordenadas na caixa −34/−26 × −57/−49 — faixas
gaúchas, com mensagem falando de Goiás. Cadastro goiano legítimo (74xxx) era
rejeitado. Sexto resquício da família que o `estado.test.ts` documenta (achei
também um código de erro `OUTSIDE_RS` vivo no serviço de CEP do frontend).
Faixas de CEP e caixa geográfica agora são dado de estado em
`backend/app/estado.py`; `backend/tests/test_estado.py` prova que a capital
passa e Porto Alegre não.

**Estado centralizado de verdade.** Oito ETLs tinham `STATE = "GO"` / `246` /
`"52"` como literal apesar do que o docstring do `estado.py` prometia — agora
importam de lá. `cli.py`: ~11 literais viraram `estado.*`. Frontend:
`GOIANIA_IBGE` → `CAPITAL_IBGE` derivado de `ESTADO.capital`; `utils/state.ts`
(que era uma SEGUNDA config de estado, com "go"/"GO"/"goias"/"Goiás" em
literal) agora deriva de `config/estado.ts`; ~40 textos de interface em 15
componentes usam `{ESTADO.nome}`/`{ESTADO.capital.nome}`; os tipos
`state: "GO"` viraram `string` com a conferência em runtime; o template do
agente ganhou `{{ESTADO_NOME}}`/`{{CAPITAL}}` e cidades-exemplo genéricas; o
prompt do backend monta o exemplo com a capital do config.

**Snapshot da pessoa errada agora é recusado.** `scripts/valida_snapshot.py`
roda ANTES de qualquer artefato ser escrito: nome TSE normalizado, partido,
SQ quando houver e UF precisam casar com o conf, senão o aplicador sai com
erro e a instalação fica intocada. É a armadilha exata do parecer — conf do
Edward apontando para o snapshot da Adriana — testada aqui: exit 1, nenhum
arquivo alterado, mensagem listando as divergências. A validação antes da
escrita também resolve o risco de instalação meio-atualizada.

**Testes endurecidos.** `nomesDeSnapshot` pega sufixo de QUALQUER UF e varre
o backend; `estadoLiterais.test.ts` (novo) guarda o outro lado — fatos do
estado atual como literal — com exclusões justificadas em comentário
(fixtures e o harness sintetizam dado goiano de propósito). São as duas
metades do mesmo defeito: sobra do estado anterior e semente do resquício da
próxima migração.

## O que o parecer pediu e ficou de fora, com o porquê

- **Imports destrutivos / base compartilhada / campanha em runtime** (itens
  5–7): decisões de produto que mudam o desenho do banco. Concordo com a
  ordem proposta — primeiro as chaves de `estado`/`dataset`/`candidato`/
  `campanha`, depois qualquer migration nova. O `delete()` total dos imports
  está confirmado como bloqueador de base compartilhada.
- **`estado.json` único gerando os três lados**: o padrão atual (três
  arquivos + testes de concordância) ficou; a geração a partir de uma fonte
  única é o passo seguinte natural e encaixa no aplicador existente.
- **`gerar_dados.sh` no pacote**: nunca chegou em nenhum zip, então não pude
  editá-lo. Os `--out` dele precisam da renomeação `-go` → sem sufixo;
  `nomesDeSnapshot.test.ts` acusa no primeiro `npm test` se sobrou.
- **`alembic upgrade head` + `pytest` num Postgres real**: obrigatórios aí, e
  o parecer está certo de que o zip não tem como prová-los.

## Validação executada aqui

- **434 testes no frontend, 398 passando** — as mesmas 36 falhas
  pré-existentes de snapshot em placeholder, confirmadas por diff de nomes
  contra a suíte da árvore intocada. Zero regressão.
- `pytest` dos módulos novos do backend (8 testes de estado + candidatura):
  todos passando. O `pytest` completo exige fastapi instalado — primeiro
  portão aí.
- Troca de candidatura provada de ponta a ponta com conf sintético masculino:
  validação de snapshot, flexão M no contrato do agente e estado do config na
  mesma saída.
