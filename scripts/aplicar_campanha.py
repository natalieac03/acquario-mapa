#!/usr/bin/env python3
"""Aplica o campanha.conf: a ÚNICA fonte de "que estado" e "qual candidatura".

A identidade da instalação vive em três linguagens (TypeScript no frontend,
Python no ETL, Python de novo no backend, que no Railway sobe sem acesso ao
resto do repositório). Mantidos à mão, esses arquivos divergiram em silêncio
mais de uma vez: contagem de municípios de outro estado, faixa de CEP do RS,
caixa geográfica do RS. Nenhum desses erros quebra build, tipo ou lint.
Aqui existe UMA fonte e o resto é gerado.

Gera (nunca edite estes arquivos à mão):

  src/config/estado.ts           estado, para a interface e o mapa
  scripts/estado.py              estado, para o ETL
  backend/app/estado.py          estado, para a API
  src/config/candidata.ts        candidatura, para a interface
  backend/app/candidata.py       candidatura, para a API e o prompt do agente
  shared/agent-tools.json        contrato do agente (do template), e a cópia
  backend/data/agent-tools.json  byte a byte que o serviço da API lê
  index.html                     título e descrição da página

e resolve o snapshot da trajetória (src/data/candidato/candidata-principal.json):
copia CANDIDATA_SNAPSHOT ou roda o ETL (process_candidato_foco.py), sempre
validando que o snapshot é da pessoa do conf ANTES de escrever qualquer coisa.

Uso, na raiz:

    python3 scripts/aplicar_campanha.py              aplica
    python3 scripts/aplicar_campanha.py --conferir   só compara (sai 1 se divergir)

O conf é lido com shlex, sem ser executado: `source` num script daria ao conf
o poder de rodar código.
"""

# Invariantes:
# - Nada é escrito antes de o snapshot existir e pertencer à pessoa do conf
#   (valida_snapshot.py): uma falha no meio deixaria identidade nova com votos
#   antigos. Casar a pessoa errada é o pior erro e é silencioso, por isso o
#   resumo final é impresso para um humano conferir.
# - Os geradores devolvem texto puro: --conferir compara byte a byte.
# - lit() produz literal com aspas duplas, válido igual em TypeScript e Python.
# - FLEXOES é a tabela única de flexão por gênero ("F" | "M"), usada pela
#   interface, pelo backend e pelo contrato do agente.
# - O contrato do agente passa por json.loads aqui, para quebrar na aplicação
#   e não no runtime do agente.

from __future__ import annotations

import argparse
import json
import re
import shlex
import shutil
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from arquivos import escrever_atomico  # noqa: E402

CONF = RAIZ / "campanha.conf"
TEMPLATE_AGENTE = RAIZ / "shared" / "agent-tools.template.json"
SNAPSHOT_DESTINO = RAIZ / "src" / "data" / "candidato" / "candidata-principal.json"

OBRIGATORIAS = (
    "ESTADO_UF",
    "ESTADO_NOME",
    "ESTADO_CODIGO_IBGE",
    "ESTADO_MUNICIPIOS",
    "ESTADO_CAPITAL_NOME",
    "ESTADO_CAPITAL_IBGE",
    "ESTADO_CENTRO_LAT",
    "ESTADO_CENTRO_LNG",
    "ESTADO_MAPA_NORTE",
    "ESTADO_MAPA_SUL",
    "ESTADO_MAPA_OESTE",
    "ESTADO_MAPA_LESTE",
    "ESTADO_VALIDACAO_LAT_MIN",
    "ESTADO_VALIDACAO_LAT_MAX",
    "ESTADO_VALIDACAO_LNG_MIN",
    "ESTADO_VALIDACAO_LNG_MAX",
    "ESTADO_CEP_FAIXAS",
    "CANDIDATA_NOME_COMPLETO",
    "CANDIDATA_MARCA",
    "CANDIDATA_PARTIDO",
    "CANDIDATA_GENERO",
)

FLEXOES = {
    "F": {
        "ela": "ela",
        "dela": "dela",
        "nela": "nela",
        "na": "na",
        "pela": "pela",
        "aCandidata": "a candidata",
    },
    "M": {
        "ela": "ele",
        "dela": "dele",
        "nela": "nele",
        "na": "no",
        "pela": "pelo",
        "aCandidata": "o candidato",
    },
}


class ErroDeConf(SystemExit):
    pass


def ler_conf(caminho: Path = CONF) -> dict[str, str]:
    if not caminho.is_file():
        raise ErroDeConf(f"erro: {caminho} não existe.")
    valores: dict[str, str] = {}
    for linha in caminho.read_text(encoding="utf-8").splitlines():
        linha = linha.strip()
        if not linha or linha.startswith("#") or "=" not in linha:
            continue
        chave, _, bruto = linha.partition("=")
        chave = chave.strip()
        if not re.fullmatch(r"[A-Z][A-Z0-9_]*", chave):
            continue
        partes = shlex.split(bruto, comments=True)
        valores[chave] = partes[0] if partes else ""
    return valores


def faixas_de_cep(bruto: str) -> list[tuple[int, int]]:
    faixas = []
    for item in bruto.split():
        inicio, separador, fim = item.partition("-")
        if not separador or not (inicio.isdigit() and fim.isdigit()):
            raise ErroDeConf(f"erro: ESTADO_CEP_FAIXAS inválido: {item!r} (use 72800000-72999999).")
        if len(inicio) != 8 or len(fim) != 8 or int(inicio) > int(fim):
            raise ErroDeConf(f"erro: ESTADO_CEP_FAIXAS inválido: {item!r}.")
        faixas.append((int(inicio), int(fim)))
    if not faixas:
        raise ErroDeConf("erro: ESTADO_CEP_FAIXAS vazio.")
    return faixas


# Artigo do nome do estado -> (forma com "de", forma com "em"): "o Rio Grande do Sul" vira
# "do"/"no", "a Bahia" vira "da"/"na", Goiás (sem artigo) fica "de"/"em".
ARTIGOS = {
    "": ("de", "em"), "o": ("do", "no"), "a": ("da", "na"),
    "os": ("dos", "nos"), "as": ("das", "nas"),
}


def com_preposicao(c: dict[str, str]) -> tuple[str, str]:
    de, em = ARTIGOS[c.get("ESTADO_ARTIGO", "")]
    return f"{de} {c['ESTADO_NOME']}", f"{em} {c['ESTADO_NOME']}"


def validar(conf: dict[str, str]) -> None:
    faltando = [chave for chave in OBRIGATORIAS if not conf.get(chave)]
    if faltando:
        raise ErroDeConf(
            "erro: campos obrigatórios vazios no campanha.conf: " + ", ".join(faltando)
        )
    erros = []
    if not re.fullmatch(r"[A-Z]{2}", conf["ESTADO_UF"]):
        erros.append("ESTADO_UF precisa ser a sigla de 2 letras maiúsculas.")
    if not re.fullmatch(r"\d{2}", conf["ESTADO_CODIGO_IBGE"]):
        erros.append("ESTADO_CODIGO_IBGE precisa ter 2 dígitos.")
    if not conf["ESTADO_MUNICIPIOS"].isdigit() or int(conf["ESTADO_MUNICIPIOS"]) <= 0:
        erros.append("ESTADO_MUNICIPIOS precisa ser inteiro positivo.")
    capital = conf["ESTADO_CAPITAL_IBGE"]
    if not re.fullmatch(r"\d{7}", capital) or not capital.startswith(conf["ESTADO_CODIGO_IBGE"]):
        erros.append("ESTADO_CAPITAL_IBGE precisa ter 7 dígitos e começar com o código do estado.")
    for chave in (
        "ESTADO_CENTRO_LAT", "ESTADO_CENTRO_LNG",
        "ESTADO_MAPA_NORTE", "ESTADO_MAPA_SUL", "ESTADO_MAPA_OESTE", "ESTADO_MAPA_LESTE",
        "ESTADO_VALIDACAO_LAT_MIN", "ESTADO_VALIDACAO_LAT_MAX",
        "ESTADO_VALIDACAO_LNG_MIN", "ESTADO_VALIDACAO_LNG_MAX",
    ):
        try:
            float(conf[chave])
        except ValueError:
            erros.append(f"{chave} precisa ser número (veio {conf[chave]!r}).")
    if conf.get("ESTADO_ARTIGO", "") not in ARTIGOS:
        erros.append(
            'ESTADO_ARTIGO deve ser "o", "a", "os", "as" ou vazio '
            f'(veio {conf["ESTADO_ARTIGO"]!r}).'
        )
    if conf["CANDIDATA_GENERO"] not in FLEXOES:
        erros.append(f'CANDIDATA_GENERO deve ser "F" ou "M" (veio {conf["CANDIDATA_GENERO"]!r}).')
    if erros:
        raise ErroDeConf("erro no campanha.conf:\n  " + "\n  ".join(erros))
    faixas_de_cep(conf["ESTADO_CEP_FAIXAS"])


def lit(valor: str) -> str:
    return json.dumps(valor, ensure_ascii=False)


def gerar_estado_ts(c: dict[str, str]) -> str:
    faixas = "\n".join(f"    [{a:_}, {b:_}]," for a, b in faixas_de_cep(c["ESTADO_CEP_FAIXAS"]))
    return f"""/**
 * ARQUIVO GERADO por scripts/aplicar_campanha.py a partir do campanha.conf.
 * Não edite à mão: para regerar, edite o campanha.conf e rode, na raiz,
 * python3 scripts/aplicar_campanha.py.
 *
 * Configuração do estado no frontend: sigla, nome, código IBGE, municípios esperados
 * (validação dura no ETL), centro e limites do mapa, capital e faixas de CEP; as URLs
 * do IBGE saem da sigla. scripts/estado.py e backend/app/estado.py saem do mesmo conf,
 * e um teste compara os três.
 */

export const ESTADO = {{
  uf: {lit(c["ESTADO_UF"])},
  nome: {lit(c["ESTADO_NOME"])},
  de: {lit(com_preposicao(c)[0])},
  em: {lit(com_preposicao(c)[1])},
  codigoIbge: {lit(c["ESTADO_CODIGO_IBGE"])},
  municipios: {int(c["ESTADO_MUNICIPIOS"])},
  centro: {{ lat: {c["ESTADO_CENTRO_LAT"]}, lng: {c["ESTADO_CENTRO_LNG"]} }},
  limites: {{
    north: {c["ESTADO_MAPA_NORTE"]},
    south: {c["ESTADO_MAPA_SUL"]},
    west: {c["ESTADO_MAPA_OESTE"]},
    east: {c["ESTADO_MAPA_LESTE"]},
  }},
  capital: {{ nome: {lit(c["ESTADO_CAPITAL_NOME"])}, codigoIbge: {lit(c["ESTADO_CAPITAL_IBGE"])} }},
  cepFaixas: [
{faixas}
  ],
}} as const;

export function cepPertenceAoEstado(cepDigitos: string): boolean {{
  if (!/^\\d{{8}}$/.test(cepDigitos)) return false;
  const numero = Number(cepDigitos);
  return ESTADO.cepFaixas.some(([inicio, fim]) => inicio <= numero && numero <= fim);
}}

export function codigoIbgeDoEstado(codigo: string): boolean {{
  return /^\\d{{7}}$/.test(codigo) && codigo.startsWith(ESTADO.codigoIbge);
}}

const parametrosMalha = new URLSearchParams({{
  formato: "application/vnd.geo+json",
  qualidade: "minima",
  intrarregiao: "municipio",
}});

export const URL_MALHA_MUNICIPAL =
  `https://servicodados.ibge.gov.br/api/v3/malhas/estados/${{ESTADO.uf}}?${{parametrosMalha.toString()}}`;

export const URL_MUNICIPIOS =
  `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${{ESTADO.uf}}/municipios`;
"""


def _faixas_py(c: dict[str, str]) -> str:
    return "\n".join(f"    ({a:_}, {b:_})," for a, b in faixas_de_cep(c["ESTADO_CEP_FAIXAS"]))


def _estado_py_comum(c: dict[str, str]) -> str:
    return f"""UF: Final[str] = {lit(c["ESTADO_UF"])}
NOME: Final[str] = {lit(c["ESTADO_NOME"])}
DE_NOME: Final[str] = {lit(com_preposicao(c)[0])}
EM_NOME: Final[str] = {lit(com_preposicao(c)[1])}
CODIGO_IBGE: Final[str] = {lit(c["ESTADO_CODIGO_IBGE"])}

MUNICIPIOS: Final[int] = {int(c["ESTADO_MUNICIPIOS"])}

CAPITAL_IBGE: Final[str] = {lit(c["ESTADO_CAPITAL_IBGE"])}
CAPITAL_NOME: Final[str] = {lit(c["ESTADO_CAPITAL_NOME"])}

CEP_FAIXAS: Final[tuple[tuple[int, int], ...]] = (
{_faixas_py(c)}
)
"""


def gerar_estado_scripts_py(c: dict[str, str]) -> str:
    return f'''"""ARQUIVO GERADO por scripts/aplicar_campanha.py a partir do campanha.conf.

Não edite à mão: para regerar, edite o campanha.conf e rode, na raiz,
python3 scripts/aplicar_campanha.py.

Configuração do estado para o ETL: sigla, nome, código IBGE, municípios esperados (os
processadores recusam uma base que não cubra exatamente esse número), capital e faixas
de CEP. Espelha src/config/estado.ts e backend/app/estado.py (um teste compara os três).
"""

from __future__ import annotations

from typing import Final

{_estado_py_comum(c)}'''


def gerar_estado_backend_py(c: dict[str, str]) -> str:
    return f'''"""ARQUIVO GERADO por scripts/aplicar_campanha.py a partir do campanha.conf.

Não edite à mão: para regerar, edite o campanha.conf e rode, na raiz,
python3 scripts/aplicar_campanha.py.

Configuração do estado para a API, que no deploy sobe só com backend/ e não enxerga
scripts/ nem src/: os fatos de scripts/estado.py e a caixa que valida coordenadas de
cadastro (mais justa que a de navegação do mapa). Pertencimento ao estado (CEP,
coordenada) mora aqui, nunca no schema. Espelha src/config/estado.ts e scripts/estado.py.
"""

from __future__ import annotations

from typing import Final

{_estado_py_comum(c)}
LATITUDE_MIN: Final[float] = {c["ESTADO_VALIDACAO_LAT_MIN"]}
LATITUDE_MAX: Final[float] = {c["ESTADO_VALIDACAO_LAT_MAX"]}
LONGITUDE_MIN: Final[float] = {c["ESTADO_VALIDACAO_LNG_MIN"]}
LONGITUDE_MAX: Final[float] = {c["ESTADO_VALIDACAO_LNG_MAX"]}
'''


def _tratamento(c: dict[str, str]) -> str:
    return c.get("CANDIDATA_NOME_TRATAMENTO") or c["CANDIDATA_NOME_COMPLETO"]


def _rotulo_aba(c: dict[str, str]) -> str:
    marca = c["CANDIDATA_MARCA"]
    return c.get("CANDIDATA_ROTULO_ABA") or (marca[:1].upper() + marca[1:].lower())


def gerar_candidata_ts(c: dict[str, str]) -> str:
    f = FLEXOES[c["CANDIDATA_GENERO"]]
    return f"""/**
 * ARQUIVO GERADO por scripts/aplicar_campanha.py a partir do campanha.conf.
 * Não edite à mão: para regerar, edite o campanha.conf e rode, na raiz,
 * python3 scripts/aplicar_campanha.py.
 *
 * Identidade da candidatura (nome, tratamento, marca, rótulo da aba, partido, gênero) e
 * as flexões de gênero prontas para a interface, as mesmas do contrato do agente. A
 * interface lê por config/campanha.ts, nunca daqui direto.
 */

export const CANDIDATA = {{
  nomeCompleto: {lit(c["CANDIDATA_NOME_COMPLETO"])},
  nomeTratamento: {lit(_tratamento(c))},
  nomeAba: {lit(c["CANDIDATA_MARCA"])},
  rotuloAba: {lit(_rotulo_aba(c))},
  partido: {lit(c["CANDIDATA_PARTIDO"])},
  genero: {lit(c["CANDIDATA_GENERO"])} as "F" | "M",
}} as const;

export const FLEXAO = {{
  ela: {lit(f["ela"])},
  dela: {lit(f["dela"])},
  nela: {lit(f["nela"])},
  na: {lit(f["na"])},
  pela: {lit(f["pela"])},
  aCandidata: {lit(f["aCandidata"])},
}} as const;
"""


def gerar_candidata_backend_py(c: dict[str, str]) -> str:
    f = FLEXOES[c["CANDIDATA_GENERO"]]
    return f'''"""ARQUIVO GERADO por scripts/aplicar_campanha.py a partir do campanha.conf.

Não edite à mão: para regerar, edite o campanha.conf e rode, na raiz,
python3 scripts/aplicar_campanha.py.

Identidade da candidatura e flexões de gênero para a API e o prompt do agente, que no
deploy sobem sem acesso a src/. Espelha src/config/candidata.ts.
"""

from __future__ import annotations

from typing import Final

NOME_COMPLETO: Final[str] = {lit(c["CANDIDATA_NOME_COMPLETO"])}
NOME_TRATAMENTO: Final[str] = {lit(_tratamento(c))}
MARCA: Final[str] = {lit(c["CANDIDATA_MARCA"])}
PARTIDO: Final[str] = {lit(c["CANDIDATA_PARTIDO"])}
GENERO: Final[str] = {lit(c["CANDIDATA_GENERO"])}

ELA: Final[str] = {lit(f["ela"])}
DELA: Final[str] = {lit(f["dela"])}
NELA: Final[str] = {lit(f["nela"])}
'''


def gerar_contrato_agente(c: dict[str, str]) -> str:
    f = FLEXOES[c["CANDIDATA_GENERO"]]
    texto = (
        TEMPLATE_AGENTE.read_text(encoding="utf-8")
        .replace("{{NOME_COMPLETO}}", c["CANDIDATA_NOME_COMPLETO"])
        .replace("{{ELA}}", f["ela"])
        .replace("{{DELA}}", f["dela"])
        .replace("{{NELA}}", f["nela"])
        .replace("{{ESTADO_NOME}}", c["ESTADO_NOME"])
        .replace("{{CAPITAL}}", c["ESTADO_CAPITAL_NOME"])
    )
    if "{{" in texto:
        raise ErroDeConf("erro: placeholder não resolvido no contrato do agente.")
    json.loads(texto)
    return texto


def gerar_index_html(c: dict[str, str], atual: str) -> str:
    marca = c["CANDIDATA_MARCA"]
    html = re.sub(
        r"<title>.*?</title>", f"<title>{marca} · Inteligência territorial</title>", atual
    )
    descricao = (
        f"{marca} — mapa de inteligência territorial do eleitorado de {c['ESTADO_NOME']}."
    )
    return re.sub(
        r'(<meta\s+name="description"\s+content=")[^"]*(")',
        lambda m: m.group(1) + descricao + m.group(2),
        html,
        flags=re.S,
    )


def artefatos(c: dict[str, str]) -> dict[Path, str]:
    contrato = gerar_contrato_agente(c)
    index = RAIZ / "index.html"
    return {
        RAIZ / "src" / "config" / "estado.ts": gerar_estado_ts(c),
        RAIZ / "scripts" / "estado.py": gerar_estado_scripts_py(c),
        RAIZ / "backend" / "app" / "estado.py": gerar_estado_backend_py(c),
        RAIZ / "src" / "config" / "candidata.ts": gerar_candidata_ts(c),
        RAIZ / "backend" / "app" / "candidata.py": gerar_candidata_backend_py(c),
        RAIZ / "shared" / "agent-tools.json": contrato,
        RAIZ / "backend" / "data" / "agent-tools.json": contrato,
        index: gerar_index_html(c, index.read_text(encoding="utf-8")),
    }


def validar_snapshot(caminho: Path, c: dict[str, str]) -> None:
    subprocess.run(
        [
            sys.executable,
            str(RAIZ / "scripts" / "valida_snapshot.py"),
            str(caminho),
            c.get("CANDIDATA_NOME_TSE") or c["CANDIDATA_NOME_COMPLETO"],
            c.get("CANDIDATA_PARTIDO_TSE", ""),
            c.get("CANDIDATA_SQ", ""),
            c["ESTADO_UF"],
        ],
        check=True,
    )


def origem_do_snapshot(c: dict[str, str]) -> Path | None:
    if not c.get("CANDIDATA_SNAPSHOT"):
        return None
    origem = RAIZ / c["CANDIDATA_SNAPSHOT"]
    if not origem.is_file():
        raise ErroDeConf(
            f"erro: CANDIDATA_SNAPSHOT aponta para {c['CANDIDATA_SNAPSHOT']}, que não existe."
        )
    return origem


def resolver_snapshot(c: dict[str, str], origem: Path | None) -> None:
    SNAPSHOT_DESTINO.parent.mkdir(parents=True, exist_ok=True)
    if origem is not None:
        if origem.resolve() == SNAPSHOT_DESTINO.resolve():
            print("snapshot: candidata-principal.json já é o CANDIDATA_SNAPSHOT — nada a copiar.")
        else:
            shutil.copyfile(origem, SNAPSHOT_DESTINO)
            print(f"snapshot: copiado de {c['CANDIDATA_SNAPSHOT']}")
        return

    if not c.get("CANDIDATA_NOME_TSE"):
        raise ErroDeConf(
            "erro: sem CANDIDATA_SNAPSHOT é preciso CANDIDATA_NOME_TSE para rodar o ETL."
        )
    secoes, candidaturas = RAIZ / "dados_tse" / "secoes", RAIZ / "dados_tse" / "candidaturas"
    if not secoes.is_dir() or not candidaturas.is_dir():
        raise ErroDeConf(
            "erro: dados_tse/secoes e dados_tse/candidaturas não encontrados. Baixe com "
            "bash gerar_dados.sh ou aponte CANDIDATA_SNAPSHOT para um snapshot pronto."
        )
    comando = [
        sys.executable, str(RAIZ / "scripts" / "process_candidato_foco.py"),
        "--nome", c["CANDIDATA_NOME_TSE"],
        "--slug", "candidata-principal",
        "--sections-dir", str(secoes),
        "--candidates-dir", str(candidaturas),
        "--anos", *c.get("CANDIDATA_ANOS", "").split(),
    ]
    if c.get("CANDIDATA_PARTIDO_TSE"):
        comando += ["--partido", c["CANDIDATA_PARTIDO_TSE"]]
    if c.get("CANDIDATA_SQ"):
        comando += ["--sq", *c["CANDIDATA_SQ"].split()]
    if (RAIZ / "dados_tse" / "locais").is_dir():
        comando += ["--places-dir", str(RAIZ / "dados_tse" / "locais")]
    print("rodando ETL da trajetória (process_candidato_foco.py)…")
    subprocess.run(comando, check=True)
    validar_snapshot(SNAPSHOT_DESTINO, c)


def imprimir_conferencia() -> None:
    dados = json.loads(SNAPSHOT_DESTINO.read_text(encoding="utf-8"))
    contests = dados.get("contests", [])
    print(f"\nconferência: {len(contests)} pleito(s) no snapshot")
    for contest in contests:
        candidatura = contest.get("candidatura", {})
        nome = candidatura.get("nomeUrna") or candidatura.get("nomeCompleto")
        print(
            f"  {contest.get('electionYear')} {contest.get('officeName')!s:<18} "
            f"{nome!s:<24} {candidatura.get('partido')} nº {candidatura.get('numero')}"
        )


def conferir(c: dict[str, str]) -> int:
    divergentes = [
        caminho.relative_to(RAIZ).as_posix()
        for caminho, texto in artefatos(c).items()
        if not caminho.is_file() or caminho.read_text(encoding="utf-8") != texto
    ]
    if divergentes:
        print("Arquivos gerados fora de sincronia com o campanha.conf:")
        for caminho in divergentes:
            print(f"  - {caminho}")
        print("Rode: python3 scripts/aplicar_campanha.py")
        return 1
    print("Todos os arquivos gerados concordam com o campanha.conf.")
    return 0


def aplicar(c: dict[str, str]) -> int:
    origem = origem_do_snapshot(c)
    if origem is not None:
        validar_snapshot(origem, c)
    gerados = artefatos(c)
    for caminho, texto in gerados.items():
        escrever_atomico(texto.encode("utf-8"), caminho)
        print(f"gerado: {caminho.relative_to(RAIZ).as_posix()}")
    resolver_snapshot(c, origem)
    imprimir_conferencia()
    return 0


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--conferir",
        action="store_true",
        help="Não escreve nada: compara os arquivos gerados com o conf (sai 1 se divergir).",
    )
    args = parser.parse_args()
    conf = ler_conf()
    validar(conf)
    sys.exit(conferir(conf) if args.conferir else aplicar(conf))


if __name__ == "__main__":
    main()
