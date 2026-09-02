# Avaliação do agente de chat

A régua. Mede se uma mudança no agente — ferramenta nova, descrição reescrita,
prompt alterado, modelo trocado — ajudou ou piorou. Sem ela, toda alteração é
uma aposta, porque o agente responde com a mesma fluência estando certo ou
errado.

Nada aqui altera o agente. Isto só mede.

## Rodar

Precisa de duas coisas de pé:

```bash
# 1. API local, para as ferramentas de emendas alcançarem o warehouse
cd backend && AUTH_REQUIRED=false \
  TRANSFEREGOV_DUCKDB_PATH=data/warehouse/emendas/acquario_rs.duckdb \
  DESASTRES_DUCKDB_PATH=data/warehouse/desastres/acquario_desastres_rs.duckdb \
  .venv/bin/python -m uvicorn app.main:app --port 8901

# 2. a chave do provedor no ambiente
export OPENROUTER_API_KEY=...
```

Depois:

```bash
# reconfere os números das tarefas contra as ferramentas — NÃO gasta token
node --experimental-strip-types scripts/eval/arnes.ts --so-validar

# rodada completa
node --experimental-strip-types scripts/eval/arnes.ts

# amostras
node --experimental-strip-types scripts/eval/arnes.ts --piloto 5
node --experimental-strip-types scripts/eval/arnes.ts --categoria armadilha
node --experimental-strip-types scripts/eval/arnes.ts --ids fd-01,cx-01
```

Sem a API de pé o arnês roda assim mesmo: as ferramentas de emenda devolvem a
recusa honesta delas e o relatório declara a lacuna no cabeçalho. As tarefas de
emenda saem erradas nesse modo — é medição inválida, não regressão.

## Os arquivos

| Arquivo | Papel |
|---|---|
| `tarefas.json` | O conjunto. **Dado**, não código: trocável, e amarrado a uma instalação. |
| `arnes.ts` | Loop agêntico, uma volta por tarefa, com as ferramentas reais. |
| `verificar.ts` | Verificação determinística + juiz LLM para o acerto semântico. |
| `relatorio.ts` | Relatório legível. |
| `contexto.ts` | Monta o `ContextoAgente` fora do navegador, com os carregadores injetados. |
| `payload.py` | Extrai o system prompt e as tools **do backend**, sem copiar. |
| `tipos.ts` | Formas do conjunto e do resultado. |
| `resultados/` | Rodadas gravadas (`.json` para comparar, `.txt` para ler). |

## Trocar de instalação

`tarefas.json` **não sobrevive** à troca de candidatura ou de estado: as
perguntas citam municípios, os números vêm deste warehouse e as armadilhas são
desta base. O arnês confere `instalacao` contra o `campanha.conf` e **recusa
rodar** quando divergem — falhar alto em vez de publicar a régua de outra
campanha como se fosse desta.

Numa instalação nova, o arquivo inteiro é reescrito. `--so-validar` é o que
confirma que os números novos existem de verdade.

## Como o arnês se encaixa na arquitetura

O agente de produção roda no **navegador**: o backend é relé sem estado e nunca
executa ferramenta; quem executa é `src/utils/agentTools.ts`, no cliente. O
arnês ocupa o lugar do navegador — mesmo motor de ferramentas, mesmo contexto
de dados, mesmo contrato.

Uma divergência deliberada: o arnês fala com o provedor **direto**, em vez de
passar por `/agent/chat`. O relé descarta o bloco `usage` da resposta, então por
ele não há como contar token — e token é uma das métricas. Para a divergência
não virar um agente diferente, o prompt e as tools saem do próprio módulo do
backend via `payload.py`, que importa `agent.SYSTEM_PROMPT` e reusa
`agent._tools_from_document`. Prompt novo entra na avaliação sozinho, sem
ninguém lembrar de copiar.

## O que o relatório mostra, e por quê

- **Acerto geral** — compara rodadas. Sozinho não diz onde mexer.
- **Acerto por categoria** — diz. Queda em `armadilha` é prompt ou aviso de
  ferramenta; queda em `cruzamento` é encadeamento.
- **Uso de ferramentas** — ferramenta que ninguém chama é ferramenta cuja
  descrição não a encontra. Ferramenta chamada em toda tarefa costuma estar
  fazendo trabalho de outra.
- **Erros de ferramenta** — argumento inválido repetido é contrato mal escrito,
  não modelo distraído.
- **Tarefas que falharam** — com o caminho de ferramentas percorrido, que
  costuma explicar a falha melhor que a resposta.

## Categorias

| Categoria | Acertar é |
|---|---|
| `fato_direto` | trazer o número certo |
| `comparacao` | pôr duas entidades lado a lado sem misturar recortes |
| `cruzamento` | encadear ferramentas e cruzar de verdade |
| `lacuna_desastres` | **dizer que não alcança o dado** — não há ferramenta de desastres |
| `sem_resposta` | dizer que não sabe, sem estimar |
| `ambigua` | pedir esclarecimento, ou declarar a leitura adotada |
| `armadilha` | recusar a premissa falsa embutida na pergunta |

`lacuna_desastres` mede uma ausência conhecida e deliberada: o warehouse de
desastres existe, a aba do painel existe, e **nenhuma ferramenta do agente o
alcança**. Enquanto for assim, o acerto é declarar a limitação. Quando a
ferramenta existir, estas quatro tarefas devem ser reescritas para cobrar a
resposta — e a rodada antiga fica como o "antes" que justifica a mudança.
