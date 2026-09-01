# Acquário Mapa — instalação Paulo Pimenta (PT-RS)

Repositório **novo**, com o código atual da plataforma e os dados do Rio
Grande do Sul. Não é um overlay: não extraia por cima de outro repositório.

---

## O que este pacote resolve

A instalação anterior do RS era **anterior à arquitetura coringa** e não tinha
seis famílias de funcionalidade. Este repositório traz o código atual:

- **Oportunidades** — os 497 municípios classificados em sete tipos de
  território, com similaridade de Gower, suavização beta-binomial, lift sobre
  o esperado e validação contra modelo nulo.
- **Estatísticas** — janela dedicada com distribuição, concentração regional e
  séries históricas.
- **Emendas parlamentares** — federal e estadual (ver pendência 4 abaixo).
- **Relatórios em PDF e Excel** com texto analítico gerado dos números.
- **Camada e aba Trajetória** da candidatura.
- **Contexto do município em todas as abas** — selecionar um município faz o
  painel inteiro falar dele, com botão para voltar ao estado inteiro.

Mais a arquitetura coringa: um `campanha.conf` gera toda a identidade, com
validação que recusa valores incoerentes antes de qualquer processamento.

## Estado da verificação

- `tsc` limpo, `npm run build` verde.
- Conferência cruzada: conf diz 497 municípios, o `electorate.json` tem 497, e
  **nenhum código IBGE fora do prefixo 43**. Sem resíduo de Goiás.
- Varredura por marca da instalação anterior no repositório inteiro: zero.

---

## Pendências — o que falta e só você pode fazer

### 1. Nome de urna e anos do TSE

O `campanha.conf` está com:

```bash
CANDIDATA_NOME_TSE="PREENCHER_NOME_URNA_TSE"
CANDIDATA_ANOS="2018 2022"     # confirme os anos em que ele concorreu
```

O `NOME_TSE` precisa bater **exatamente** com o cadastro do TSE. Nome errado
não dá erro — dá aba de trajetória vazia. Para descobrir o nome exato:

```bash
cd ~/pimenta-mapa
python3 - <<'PY'
import zipfile, csv, io
z = zipfile.ZipFile("dados_tse/candidaturas/consulta_cand_2022.zip")
nome = [n for n in z.namelist() if n.endswith("_RS.csv")][0]
with z.open(nome) as f:
    leitor = csv.DictReader(io.TextIOWrapper(f, "latin-1"), delimiter=";")
    for linha in leitor:
        alvo = (linha["NM_CANDIDATO"] + linha["NM_URNA_CANDIDATO"]).upper()
        if "PIMENTA" in alvo:
            print(linha["ANO_ELEICAO"], "|", linha["NM_URNA_CANDIDATO"],
                  "|", linha["NM_CANDIDATO"], "|", linha["SG_PARTIDO"],
                  "|", linha["DS_CARGO"], "|", linha["DS_SIT_TOT_TURNO"])
PY
```

Depois:

```bash
bash aplicar_campanha.sh
python3 scripts/process_candidato_foco.py \
  --nome "NOME_DE_URNA_EXATO" \
  --slug candidata-principal \
  --partido PT \
  --anos 2018 2022 \
  --sections-dir dados_tse/secoes \
  --candidates-dir dados_tse/candidaturas \
  --places-dir dados_tse/locais \
  --output-dir src/data/candidato
python3 scripts/valida_snapshot.py
npm run build
```

### 2. Três snapshots vieram PENDENTES da instalação anterior

Não são falha deste pacote — chegaram assim, com `status: "pendente"`:

| Arquivo | O que fica sem dado | Como gerar |
|---|---|---|
| `party-votes.json` | Espectro municipal (2020/2024) | `scripts/process_tse_municipal.py` com os ZIPs de 2020 e 2024 |
| `age-structure.json` | Indicadores de faixa etária | `scripts/process_ibge_age.py` |
| `literacy.json` | Indicador de alfabetização | `scripts/process_ibge_literacy.py` |

O que **já funciona**: eleitorado (TSE 2026, 497 municípios), socioeconômico
(IBGE, 497), histórico de Presidente e Governador de 2022, locais de votação.

Os três pendentes afetam **Oportunidades**, que usa faixa etária e
escolaridade entre as variáveis de similaridade. Rode-os antes de confiar na
classificação de território.

### 3. Suíte de testes: 37 falhas de fixture no frontend

A suíte do backend está limpa (86 testes, 0 falhas): as fixtures de Goiás dos
testes de estado, cadastro, CLI e demonstração foram migradas para o RS em
31/08/2026, e o teste do agente deixou de depender do ambiente da máquina.

`npm test` (frontend) ainda acusa 37 falhas. **Nenhuma delas é bug de
código** — são testes que comparam os snapshots reais (hoje do RS) com
expectativas de Goiás cravadas: "cobrem os 246 municípios", quintis do
eleitorado goiano, totais oficiais dos pleitos de GO e a candidatura
anterior (feminina; o foco atual é PAULO PIMENTA). Elas comparam o
comportamento com um estado que esta instalação não é.

O `tsc`, o `build` e a conferência cruzada dos dados passam limpos; a
aplicação funciona. Migrar as fixtures para dados do RS é trabalho à parte, e
vale fazer antes de confiar na suíte como rede de segurança aqui.

Já corrigido neste pacote: o guarda `scripts/tests/estado.test.ts`, que
proibia a sigla "rs" no código porque nasceu quando a plataforma foi apontada
do RS para Goiás — apontado de volta, ele acusava o valor certo e ignorava o
errado. Agora varre as 27 UFs e deriva as expectativas do `campanha.conf`,
passando nos dois estados.

### 4. Infraestrutura separada

Os `.env` viraram `.env.example` com `PREENCHER` nos segredos:

```bash
cp .env.example .env
cp backend/.env.example backend/.env
```

- **Banco de dados próprio.** O Postgres guarda cadastros com dado pessoal;
  duas campanhas compartilhando banco é vazamento entre clientes.
- Chave de sessão nova: `openssl rand -hex 32`.

### 5. Emendas do RS

RESOLVIDO em 31/08/2026: o pipeline do `acquario-data` processou o recorte
gaúcho (run `rs-definitivo-20260825-1926`, warehouse `warehouse-autoria-v2`,
APPROVED com 0 erros de gate) e o `TRANSFEREGOV_DUCKDB_PATH` aponta para ele
via symlink `current`. A medida de dinheiro é `valor_emenda_assinada`
("destinado", nunca "recebido"); o modo por parlamentar lê a linhagem de
autoria com classificação territorial, e o mapa marca municípios com valor
destinado e nenhum desembolso registrado. Detalhes no LEIA.md do
`acquario-data`.

---

## Subir o repositório

```bash
cd ~/pimenta-mapa
git init && git add . && git commit -m "Instalação inicial — Paulo Pimenta (PT-RS)"
git remote add origin https://github.com/natalieac03/pimenta-mapa.git
git push -u origin main
```

## Trocar a identidade depois

Edite **só** o `campanha.conf` e rode `bash aplicar_campanha.sh`. Ele regenera
os cinco arquivos de configuração mais `index.html`, os dois Caddyfiles e os
dois `agent-tools.json`.

`bash aplicar_campanha.sh --conferir` não escreve nada e acusa se alguém
editou um arquivo gerado à mão.

## Convenção permanente: grafia do nome da candidatura

O sobrenome é nome próprio e leva maiúscula SEMPRE — em qualquer posição da
frase, em qualquer rótulo, título, tooltip, aria-label, placeholder ou
mensagem. Correto: "Pimenta", "Paulo Pimenta", "Emendas destinadas por
Pimenta". Errado: "pimenta", "emendas do pimenta", "aba pimenta".

Como a regra se sustenta no código:

- Todo texto de interface usa os campos do conf **verbatim**
  (`CANDIDATA.nomeCompleto`, `nomeTratamento`, `rotuloAba`, `nomeAba`, via a
  fachada `src/config/campanha.ts`). Nunca aplique `.toLowerCase()`,
  `.toUpperCase()` ou `text-transform` sobre esses campos.
- A capitalização correta mora no `campanha.conf`; os geradores
  (`scripts/aplicar_campanha.sh`, `backend/scripts/aplicar_campanha.py`) a
  preservam byte a byte. Se um rótulo sair errado, o lugar de corrigir é o
  conf — nunca o arquivo gerado.
- Exceção legítima: slugs internos (`parlamentar_slug = "paulo-pimenta"`)
  são minúsculos por contrato do warehouse e nunca chegam à tela.
- Atenção ao fallback de `CANDIDATA_ROTULO_ABA` no gerador: derivado da
  marca, ele rebaixa tudo depois da primeira letra ("ZÉ MARIA" viraria
  "Zé maria"). Para marca de mais de uma palavra, declare o
  `CANDIDATA_ROTULO_ABA` explicitamente no conf.
