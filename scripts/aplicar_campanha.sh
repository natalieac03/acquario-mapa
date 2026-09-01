#!/usr/bin/env bash
# ============================================================================
# aplicar_campanha.sh — materializa o campanha.conf na instalação INTEIRA
# ============================================================================
#
# Lê o campanha.conf da raiz e produz TUDO que depende de qual candidatura é
# esta — quatro artefatos gerados, mais o snapshot:
#
#   1. src/config/candidata.ts ................ identidade para a interface
#   2. backend/app/candidata.py ............... identidade para a API e o agente
#   3. shared/agent-tools.json ................ contrato do agente, flexionado
#      + backend/data/agent-tools.json          (cópia byte a byte; um teste
#                                                exige que sejam idênticos)
#   4. src/data/candidato/candidata-principal.json ... trajetória eleitoral
#
# Os itens 1–3 saem de template ou de heredoc; o 4 sai do ETL ou de uma cópia
# (ver CANDIDATA_SNAPSHOT no conf). Tudo o mais no repositório é camada de
# estado (estado.ts / scripts/estado.py / backend/app/estado.py + dados
# TSE/IBGE do gerar_dados.sh) ou código neutro que só conhece a candidatura
# através destes artefatos.
#
# Trocar de candidatura: editar o campanha.conf, rodar este script, buildar.
# Idempotente — rodar duas vezes produz o mesmo resultado.
# ============================================================================

set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONF="$RAIZ/campanha.conf"

if [[ ! -f "$CONF" ]]; then
  echo "erro: $CONF não existe. Copie o campanha.conf de exemplo e edite." >&2
  exit 1
fi

# shellcheck source=/dev/null
source "$CONF"

# --- Validação antes de tocar em qualquer arquivo ---------------------------

faltando=()
[[ -n "${CANDIDATA_NOME_COMPLETO:-}" ]] || faltando+=(CANDIDATA_NOME_COMPLETO)
[[ -n "${CANDIDATA_MARCA:-}" ]] || faltando+=(CANDIDATA_MARCA)
[[ -n "${CANDIDATA_PARTIDO:-}" ]] || faltando+=(CANDIDATA_PARTIDO)
[[ -n "${CANDIDATA_GENERO:-}" ]] || faltando+=(CANDIDATA_GENERO)

if (( ${#faltando[@]} > 0 )); then
  echo "erro: campos obrigatórios vazios no campanha.conf: ${faltando[*]}" >&2
  exit 1
fi

if [[ "$CANDIDATA_GENERO" != "F" && "$CANDIDATA_GENERO" != "M" ]]; then
  echo "erro: CANDIDATA_GENERO deve ser \"F\" ou \"M\" (veio \"$CANDIDATA_GENERO\")." >&2
  exit 1
fi

# Tratamento curto: opcional, com o nome completo como fallback declarado.
TRATAMENTO="${CANDIDATA_NOME_TRATAMENTO:-$CANDIDATA_NOME_COMPLETO}"

# Rótulo curto da aba do painel ("Pimenta", "Fulano"): derivado da marca,
# primeira maiúscula e o resto minúsculo. CANDIDATA_ROTULO_ABA sobrepõe.
ROTULO_ABA="${CANDIDATA_ROTULO_ABA:-$(python3 -c "import sys;m=sys.argv[1];print(m[:1].upper()+m[1:].lower())" "$CANDIDATA_MARCA")}"

# Flexões de gênero usadas em prosa de interface e no contrato do agente.
# Ficam AQUI, geradas uma vez, em vez de espalhadas por ternários nos
# componentes: prosa flexionada em dez lugares diferentes foi exatamente o
# vazamento que este script existe para estancar.
if [[ "$CANDIDATA_GENERO" == "F" ]]; then
  FX_ELA="ela"; FX_DELA="dela"; FX_NELA="nela"; FX_NA="na"; FX_PELA="pela"; FX_A_CANDIDATA="a candidata"
else
  FX_ELA="ele"; FX_DELA="dele"; FX_NELA="nele"; FX_NA="no"; FX_PELA="pelo"; FX_A_CANDIDATA="o candidato"
fi

# --- 0. validar o snapshot ANTES de escrever qualquer artefato ---------------
# A ordem importa: a versão anterior gerava candidata.ts primeiro e só depois
# resolvia o snapshot. Uma falha no meio deixava a instalação com identidade
# nova e votos antigos — atualizada pela metade, que é pior que não
# atualizada. Agora nada é escrito antes de o snapshot existir e pertencer à
# pessoa do conf.

if [[ -n "${CANDIDATA_SNAPSHOT:-}" ]]; then
  ORIGEM_SNAPSHOT="$RAIZ/$CANDIDATA_SNAPSHOT"
  if [[ ! -f "$ORIGEM_SNAPSHOT" ]]; then
    echo "erro: CANDIDATA_SNAPSHOT aponta para $CANDIDATA_SNAPSHOT, que não existe." >&2
    exit 1
  fi
  python3 "$RAIZ/scripts/valida_snapshot.py" "$ORIGEM_SNAPSHOT" \
    "${CANDIDATA_NOME_TSE:-$CANDIDATA_NOME_COMPLETO}" \
    "${CANDIDATA_PARTIDO_TSE:-}" "${CANDIDATA_SQ:-}"
fi

# --- 1. src/config/candidata.ts ---------------------------------------------

DESTINO_TS="$RAIZ/src/config/candidata.ts"
mkdir -p "$(dirname "$DESTINO_TS")"
cat > "$DESTINO_TS" <<TS
/**
 * ARQUIVO GERADO por scripts/aplicar_campanha.sh a partir do campanha.conf.
 * NÃO EDITE À MÃO: a próxima aplicação sobrescreve. Para mudar qualquer
 * valor, edite o campanha.conf e rode o aplicador de novo.
 *
 * Identidade da candidatura atendida por esta instalação — fonte única da
 * verdade sobre "quem é a candidatura", no mesmo papel que
 * \`config/estado.ts\` cumpre para "que estado é este".
 */

export const CANDIDATA = {
  /** Nome como aparece em texto corrido e em cabeçalho de janela. */
  nomeCompleto: "$CANDIDATA_NOME_COMPLETO",
  /** Forma de tratamento curta para frases de interface. */
  nomeTratamento: "$TRATAMENTO",
  /** Marca em caixa alta: aba do navegador, tela de carregamento, cabeçalho. */
  nomeAba: "$CANDIDATA_MARCA",
  /** Rótulo curto da aba do painel do mapa. */
  rotuloAba: "$ROTULO_ABA",
  partido: "$CANDIDATA_PARTIDO",
  /** "F" | "M": flexiona rótulos de cargo e de resultado. */
  genero: "$CANDIDATA_GENERO",
} as const;

/**
 * Flexões prontas para prosa de interface. Geradas aqui — em vez de ternário
 * por componente — para a flexão morar num lugar só e ser a mesma do
 * contrato do agente, que sai deste mesmo conf.
 */
export const FLEXAO = {
  ela: "$FX_ELA",
  dela: "$FX_DELA",
  nela: "$FX_NELA",
  /** "na"/"no": "quem vota <na> <tratamento>". */
  na: "$FX_NA",
  /** "pela"/"pelo": "disputada <pela> candidatura". */
  pela: "$FX_PELA",
  aCandidata: "$FX_A_CANDIDATA",
} as const;
TS
echo "gerado: src/config/candidata.ts ($CANDIDATA_NOME_COMPLETO, $CANDIDATA_PARTIDO)"

# --- 1b. index.html: título e descrição da página --------------------------
# O index.html é estático — não importa candidata.ts — então a marca gravada
# nele sobreviveria à troca. O aplicador reescreve por regex as duas linhas,
# de forma idempotente: rodar duas vezes dá o mesmo resultado.
if [[ -f "$RAIZ/index.html" ]]; then
  ESTADO_NOME_HTML="$(python3 -c "import sys;sys.path.insert(0,'$RAIZ/scripts');import estado;print(estado.NOME)" 2>/dev/null || echo "")"
  python3 - "$RAIZ/index.html" "$CANDIDATA_MARCA" "$ESTADO_NOME_HTML" <<'PYHTML'
import re
import sys

caminho, marca, estado_nome = sys.argv[1:4]
with open(caminho, encoding="utf-8") as f:
    html = f.read()
html = re.sub(r"<title>.*?</title>", f"<title>{marca} · Inteligência territorial</title>", html)
descricao = f"{marca} — mapa de inteligência territorial do eleitorado"
if estado_nome:
    descricao += f" de {estado_nome}"
descricao += "."
html = re.sub(
    r'(<meta\s+name="description"\s+content=")[^"]*(")',
    lambda m: m.group(1) + descricao + m.group(2),
    html,
    flags=re.S,
)
with open(caminho, "w", encoding="utf-8") as f:
    f.write(html)
PYHTML
  echo "gerado: index.html (título e descrição)"
fi

# --- 2 e 3. lado do backend e contrato do agente ----------------------------
# Delegados a scripts próprios em vez de repetidos aqui.
#
# O backend precisa saber gerar os próprios artefatos sozinho — ele roda como
# serviço à parte, com Root Directory backend/, e pode virar repositório
# separado. Se este script mantivesse a sua cópia da geração, seriam duas
# implementações do mesmo formato para divergirem em silêncio. Uma só,
# chamada dos dois lugares.

BACKEND_APLICADOR="$RAIZ/backend/scripts/aplicar_campanha.py"
TEMPLATE="$RAIZ/shared/agent-tools.template.json"

if [[ -f "$BACKEND_APLICADOR" ]]; then
  python3 "$BACKEND_APLICADOR" --conf "$CONF" | sed 's/^/  backend: /'
  # Fora do Railway, shared/ e a fonte da verdade; o backend acabou de gerar
  # a copia dele, entao alinhamos as duas a partir dela.
  if [[ -f "$RAIZ/backend/data/agent-tools.json" && -d "$RAIZ/shared" ]]; then
    cp "$RAIZ/backend/data/agent-tools.json" "$RAIZ/shared/agent-tools.json"
    echo "gerado: shared/agent-tools.json (identico a backend/data/)"
  fi
elif [[ -f "$TEMPLATE" ]]; then
  echo "aviso: backend/ ausente nesta arvore — so o contrato em shared/ sera gerado."
  # Oito argumentos, na ordem do gerador. Faltavam ESTADO_NOME e CAPITAL, e
  # como o gerador exige a contagem exata, este ramo morria com a mensagem de
  # uso em vez de gerar o contrato — sintoma que só aparecia numa árvore sem
  # backend/, que é onde ninguém olha.
  python3 "$RAIZ/scripts/gerar_agent_tools.py" "$TEMPLATE" \
    "$RAIZ/shared/agent-tools.json" \
    "$CANDIDATA_NOME_COMPLETO" "$FX_ELA" "$FX_DELA" "$FX_NELA" \
    "$ESTADO_NOME" "$ESTADO_CAPITAL_NOME"
  echo "gerado: shared/agent-tools.json"
else
  echo "aviso: sem backend/ e sem template — contrato do agente nao regenerado."
fi

# --- 4. src/data/candidato/candidata-principal.json --------------------------

DESTINO_SNAPSHOT="$RAIZ/src/data/candidato/candidata-principal.json"
mkdir -p "$(dirname "$DESTINO_SNAPSHOT")"

if [[ -n "${CANDIDATA_SNAPSHOT:-}" ]]; then
  ORIGEM="$ORIGEM_SNAPSHOT"
  if [[ "$ORIGEM" -ef "$DESTINO_SNAPSHOT" ]]; then
    echo "snapshot: candidata-principal.json já é o próprio CANDIDATA_SNAPSHOT — nada a copiar."
  else
    cp "$ORIGEM" "$DESTINO_SNAPSHOT"
    echo "snapshot: copiado de $CANDIDATA_SNAPSHOT"
  fi
else
  if [[ -z "${CANDIDATA_NOME_TSE:-}" ]]; then
    echo "erro: sem CANDIDATA_SNAPSHOT é preciso CANDIDATA_NOME_TSE para rodar o ETL." >&2
    exit 1
  fi
  if [[ ! -d "$RAIZ/dados_tse/secoes" || ! -d "$RAIZ/dados_tse/candidaturas" ]]; then
    echo "erro: dados_tse/secoes e dados_tse/candidaturas não encontrados." >&2
    echo "      Baixe os pacotes com: bash gerar_dados.sh" >&2
    echo "      Ou aponte CANDIDATA_SNAPSHOT para um snapshot pronto." >&2
    exit 1
  fi

  ARGS=(
    --nome "$CANDIDATA_NOME_TSE"
    --slug candidata-principal
    --sections-dir "$RAIZ/dados_tse/secoes"
    --candidates-dir "$RAIZ/dados_tse/candidaturas"
  )
  # shellcheck disable=SC2086
  ARGS+=(--anos $CANDIDATA_ANOS)
  [[ -n "${CANDIDATA_PARTIDO_TSE:-}" ]] && ARGS+=(--partido "$CANDIDATA_PARTIDO_TSE")
  # shellcheck disable=SC2086
  [[ -n "${CANDIDATA_SQ:-}" ]] && ARGS+=(--sq $CANDIDATA_SQ)
  [[ -d "$RAIZ/dados_tse/locais" ]] && ARGS+=(--places-dir "$RAIZ/dados_tse/locais")

  echo "rodando ETL da trajetória (process_candidato_foco.py)…"
  python3 "$RAIZ/scripts/process_candidato_foco.py" "${ARGS[@]}"
  python3 "$RAIZ/scripts/valida_snapshot.py" "$DESTINO_SNAPSHOT" \
    "${CANDIDATA_NOME_TSE}" "${CANDIDATA_PARTIDO_TSE:-}" "${CANDIDATA_SQ:-}"
fi

# --- Conferência final -------------------------------------------------------
# O pior erro possível aqui é silencioso: casar a candidatura errada. O
# resumo impresso existe para um humano bater o olho e conferir.

python3 - "$DESTINO_SNAPSHOT" <<'PY'
import json
import sys

with open(sys.argv[1], encoding="utf-8") as f:
    dados = json.load(f)

contests = dados.get("contests", [])
print(f"\nconferência: {len(contests)} pleito(s) no snapshot")
for c in contests:
    cand = c.get("candidatura", {})
    print(
        f"  {c.get('electionYear')} {c.get('officeName'):<18} "
        f"{cand.get('nomeUrna') or cand.get('nomeCompleto')!s:<24} "
        f"{cand.get('partido')!s:<8} {c.get('municipiosComVoto')} município(s)"
    )
print("\nConfira se a pessoa acima é a do campanha.conf. Se sim: npx tsc -b && npm run build")
PY
