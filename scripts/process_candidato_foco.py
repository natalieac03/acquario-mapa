#!/usr/bin/env python3
"""Extrai a trajetória eleitoral COMPLETA de uma candidatura, eleição por eleição.

Por que um script separado dos demais: o `process_tse_sections.py` agrega por
PARTIDO, porque é isso que a leitura ideológica precisa. Uma aba dedicada a uma
candidata precisa do oposto — o voto NOMINAL dela, separado do partido, em cada
município e em cada local de votação. Gerar isso para todas as candidaturas
explodiria o tamanho dos arquivos (dezenas de milhares de candidatos × milhares
de locais); gerar só para as candidaturas em foco cabe folgadamente.

O que sai daqui, por eleição em que a pessoa concorreu:

* votos totais no estado e a posição dela entre as candidaturas do mesmo cargo;
* votos por município, com três denominadores diferentes, porque cada um
  responde a uma pergunta distinta:
    - % dos votos nominais válidos do cargo  -> força bruta no território
    - % do voto do próprio partido           -> quanto do PT ali é nominalmente dela
    - posição entre todas as candidaturas    -> domínio local
* votos por LOCAL DE VOTAÇÃO e por BAIRRO, quando existe o cadastro de locais
  daquele ano — é o recorte que mostra onde ela cresceu dentro da cidade;
* concentração: que fatia da votação dela veio dos N maiores municípios.

Disciplina de dados, igual à do resto do projeto: nada é inventado. Município
sem voto apurado sai ausente (não vira zero), ano sem arquivo é reportado em vez
de estimado, e a identificação da candidatura é sempre impressa para conferência
humana — casar a pessoa errada seria o pior erro possível aqui, e silencioso.

Uso típico (depois de baixar os pacotes com o gerar_dados.sh):

    python3 scripts/process_candidato_foco.py \\
        --nome "ADRIANA ACCORSI" \\
        --sections-dir dados_tse/secoes \\
        --candidates-dir dados_tse/candidaturas \\
        --places-dir dados_tse/locais \\
        --anos 2014 2016 2018 2020 2022 2024
"""

# Uma passada só pela votação (dezenas de milhões de linhas). Invariantes:
# - Casa pelo NOME COMPLETO normalizado (nome de urna se repete), imprime tudo o
#   que casou e deduplica por SQ_CANDIDATO; homônimos no mesmo cargo e ano param
#   o script até --partido/--sq desempatar: nunca escolher em silêncio.
# - Chave do voto decidida por ARQUIVO, não por linha (misturar partiria a pessoa
#   em duas chaves): SQ_CANDIDATO quando existe (SQ vazio/negativo é branco/nulo);
#   nos pacotes até 2014, cargo + unidade eleitoral + número, pois o número
#   sozinho repete ("13" para Prefeito em cada cidade). 95 a 98 são branco, nulo
#   e anulado; sem SG_UE a unidade é a UF ou, nos cargos 11 e 13, o município; só
#   SG_UE numérico passa por normalize_code. O alvo entra pelas duas chaves.
# - Locais: chave (município, zona, seção, turno), turno 0 se o cadastro não diz;
#   placeId com zfill(5) para casar com o cadastro de process_tse_sections.py.
# - Ano com candidatura e zero voto vira ALERTA com diagnóstico. Taxa sem
#   denominador é None, não 0; a posição no município conta só quem teve voto;
#   OFFICES cobre todo cargo possível, mas sai só o que a pessoa disputou.

from __future__ import annotations

import argparse
import json
import sys
import unicodedata
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from estado import MUNICIPIOS, UF  # noqa: E402
from tse_io import csv_reader, write_json_atomic  # noqa: E402

SCHEMA_VERSION = 1
ORDINARY_ELECTION_TYPE = 2

OFFICES = {
    1: "Presidente",
    3: "Governador",
    5: "Senador",
    6: "Deputado Federal",
    7: "Deputado Estadual",
    8: "Deputado Distrital",
    11: "Prefeito",
    13: "Vereador",
}

MISSING_MARKERS = {"", "#NULO#", "#NULO", "#NE#", "#NE", "#NI#", "NA", "N/A", "NULL"}

CANDIDATES_URL = "https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand"
SECTIONS_URL = "https://dadosabertos.tse.jus.br/dataset/"

TOPO_CONCENTRACAO = (5, 10, 20)


def clean_label(value: str | None) -> str:
    if value is None:
        return ""
    texto = value.strip().strip('"').strip()
    return "" if texto.upper() in MISSING_MARKERS else texto


def parse_int(value: str | None, campo: str, linha: int) -> int:
    texto = clean_label(value)
    if not texto:
        return 0
    try:
        return int(texto)
    except ValueError as erro:
        raise RuntimeError(f"{campo} não numérico na linha {linha}: {value!r}") from erro


def normalizar(texto: str) -> str:
    decomposto = unicodedata.normalize("NFD", texto)
    sem_acento = "".join(c for c in decomposto if not unicodedata.combining(c))
    return " ".join(sem_acento.upper().split())


def normalize_code(value: str | None) -> str:
    return clean_label(value).lstrip("0") or "0"


def membros_csv(archive: ZipFile, prefixo: str) -> list[str]:
    return [
        nome
        for nome in archive.namelist()
        if Path(nome).name.lower().startswith(prefixo.lower())
        and nome.lower().endswith(".csv")
    ]


def carregar_municipios(
    caminho: Path, esperados: int = MUNICIPIOS
) -> tuple[dict[str, str], dict[str, str]]:
    payload = json.loads(caminho.read_text(encoding="utf-8"))
    registros = payload.get("municipalities") or {}
    metadata = payload.get("metadata") or {}
    if metadata.get("status") == "pendente" or not registros:
        raise SystemExit(
            f"{caminho.name} ainda é um placeholder. Rode `bash gerar_dados.sh` "
            "primeiro: sem a correspondência TSE/IBGE não dá para localizar os votos."
        )
    if len(registros) != esperados:
        raise SystemExit(
            f"{caminho.name} tem {len(registros)} municípios; {UF} deveria ter "
            f"{esperados}. Regere a base antes de continuar."
        )
    tse_para_ibge: dict[str, str] = {}
    nomes: dict[str, str] = {}
    for ibge, registro in registros.items():
        tse = normalize_code(str(registro.get("tseCode", "")))
        if tse:
            tse_para_ibge[tse] = ibge
        nomes[ibge] = str(registro.get("name", ""))
    return tse_para_ibge, nomes


def localizar_candidaturas(
    caminho: Path, ano: int, nome_alvo: str
) -> list[dict[str, Any]]:
    alvo = normalizar(nome_alvo)
    encontrados: list[dict[str, Any]] = []
    with ZipFile(caminho) as archive:
        membros = membros_csv(archive, f"consulta_cand_{ano}_")
        if not membros:
            raise RuntimeError(f"Nenhum CSV consulta_cand_{ano}_*.csv em {caminho.name}.")
        for membro in membros:
            with archive.open(membro) as raw:
                leitor = csv_reader(raw)
                campos = set(leitor.fieldnames or [])
                if "NM_CANDIDATO" not in campos:
                    continue
                for numero, linha in enumerate(leitor, start=2):
                    if clean_label(linha.get("SG_UF")).upper() not in {UF, "BR"}:
                        continue
                    nome = normalizar(clean_label(linha.get("NM_CANDIDATO")))
                    urna = normalizar(clean_label(linha.get("NM_URNA_CANDIDATO")))
                    if alvo not in (nome, urna) and not (
                        len(alvo) > 8 and (alvo in nome or alvo in urna)
                    ):
                        continue
                    cargo = parse_int(linha.get("CD_CARGO"), "CD_CARGO", numero)
                    if cargo not in OFFICES:
                        continue
                    encontrados.append(
                        {
                            "sqCandidato": clean_label(linha.get("SQ_CANDIDATO")),
                            "sgUe": normalizar_ue(linha.get("SG_UE")),
                            "nomeCompleto": clean_label(linha.get("NM_CANDIDATO")),
                            "nomeUrna": clean_label(linha.get("NM_URNA_CANDIDATO")),
                            "partido": clean_label(linha.get("SG_PARTIDO")).upper(),
                            "numero": clean_label(linha.get("NR_CANDIDATO")),
                            "officeCode": cargo,
                            "officeName": OFFICES[cargo],
                            "situacaoCandidatura": clean_label(
                                linha.get("DS_SITUACAO_CANDIDATURA")
                            ),
                            "resultado": clean_label(linha.get("DS_SIT_TOT_TURNO")),
                            "electionYear": ano,
                        }
                    )
    por_sq: dict[str, dict[str, Any]] = {}
    for registro in encontrados:
        chave = registro["sqCandidato"]
        if chave and chave not in por_sq:
            por_sq[chave] = registro
    return list(por_sq.values())


def carregar_locais(
    caminho: Path, tse_para_ibge: dict[str, str]
) -> dict[tuple[str, int, int, int], dict[str, Any]]:
    indice: dict[tuple[str, int, int, int], dict[str, Any]] = {}
    with ZipFile(caminho) as archive:
        csvs = [n for n in archive.namelist() if n.lower().endswith(".csv")]
        if not csvs:
            raise RuntimeError(f"Nenhum CSV em {caminho.name}.")
        with archive.open(csvs[0]) as raw:
            leitor = csv_reader(raw)
            campos = set(leitor.fieldnames or [])
            col_bairro = next(
                (c for c in ("NM_BAIRRO", "DS_BAIRRO") if c in campos), None
            )
            col_turno = "NR_TURNO" if "NR_TURNO" in campos else None
            for numero, linha in enumerate(leitor, start=2):
                if clean_label(linha.get("SG_UF")).upper() != UF:
                    continue
                tse = normalize_code(linha.get("CD_MUNICIPIO"))
                ibge = tse_para_ibge.get(tse)
                if not ibge:
                    continue
                zona = parse_int(linha.get("NR_ZONA"), "NR_ZONA", numero)
                secao = parse_int(linha.get("NR_SECAO"), "NR_SECAO", numero)
                local = parse_int(
                    linha.get("NR_LOCAL_VOTACAO"), "NR_LOCAL_VOTACAO", numero
                )
                turno = (
                    parse_int(linha.get(col_turno), col_turno, numero) if col_turno else 0
                )
                chave = (tse, zona, secao, turno)
                if chave in indice:
                    continue
                bairro = clean_label(linha.get(col_bairro)) if col_bairro else ""
                indice[chave] = {
                    "placeId": f"{tse.zfill(5)}-{zona}-{local}",
                    "ibgeCode": ibge,
                    "nome": clean_label(linha.get("NM_LOCAL_VOTACAO")),
                    "bairro": bairro,
                    "bairroChave": normalizar(bairro),
                }
    return indice


def normalizar_ue(valor: str | None) -> str:
    bruto = clean_label(valor).upper()
    return normalize_code(bruto) if bruto.isdigit() else bruto


def chave_por_numero(cargo: int, sg_ue: str, numero: str) -> str:
    return f"ue:{normalizar_ue(sg_ue)}|{cargo}|{numero.lstrip('0') or '0'}"


Locais = dict[tuple[str, int, int, int], dict[str, Any]]


def _novo_pleito(ano: int, cargo: int, turno: int) -> dict[str, Any]:
    chave = f"{ano}-{cargo}-{turno}"
    return {
        "id": chave,
        "electionYear": ano,
        "officeCode": cargo,
        "officeName": OFFICES.get(cargo, str(cargo)),
        "round": turno,
        "validosPorMunicipio": defaultdict(int),
        "partidoPorMunicipio": defaultdict(int),
        "porCandidatura": defaultdict(lambda: defaultdict(int)),
        "totalPorCandidatura": defaultdict(int),
        "focoPorMunicipio": defaultdict(int),
        "focoPorLocal": defaultdict(int),
        "focoPorBairro": defaultdict(lambda: defaultdict(int)),
        "focoTotal": 0,
        "secoesSemLocal": 0,
        "datasEleicao": set(),
    }


@dataclass
class Apuracao:
    ano: int
    tse_para_ibge: dict[str, str]
    locais: Locais | None
    chaves_alvo: dict[str, dict[str, Any]]
    partidos_foco: set[str]
    pleitos: dict[str, dict[str, Any]] = field(default_factory=dict)
    diagnostico: dict[str, Any] = field(
        default_factory=lambda: {
            "estrategias": set(),
            "linhasLidas": 0,
            "linhasNominais": 0,
            "colunasSemIdentificacao": [],
        }
    )

    def pleito(self, cargo: int, turno: int) -> dict[str, Any]:
        chave = f"{self.ano}-{cargo}-{turno}"
        if chave not in self.pleitos:
            self.pleitos[chave] = _novo_pleito(self.ano, cargo, turno)
        return self.pleitos[chave]


@dataclass
class ArquivoDeVotos:
    estrategia: str
    col_partido: str | None
    col_numero: str | None
    col_ue: str | None


def _chaves_alvo(alvos_por_sq: dict[str, dict[str, Any]]) -> dict[str, dict[str, Any]]:
    chaves_alvo: dict[str, dict[str, Any]] = {}
    for sq, alvo in alvos_por_sq.items():
        if sq:
            chaves_alvo[f"sq:{sq}"] = alvo
        if alvo.get("sgUe") and alvo.get("numero"):
            chaves_alvo[
                chave_por_numero(alvo["officeCode"], alvo["sgUe"], alvo["numero"])
            ] = alvo
    return chaves_alvo


def apurar(
    caminho: Path,
    ano: int,
    alvos_por_sq: dict[str, dict[str, Any]],
    tse_para_ibge: dict[str, str],
    locais: Locais | None,
) -> tuple[dict[str, dict[str, Any]], dict[str, Any]]:
    apuracao = Apuracao(
        ano,
        tse_para_ibge,
        locais,
        _chaves_alvo(alvos_por_sq),
        {alvo["partido"] for alvo in alvos_por_sq.values()},
    )
    with ZipFile(caminho) as archive:
        membros = membros_csv(archive, f"votacao_secao_{ano}_")
        if not membros:
            raise RuntimeError(f"Nenhum CSV votacao_secao_{ano}_*.csv em {caminho.name}.")
        for membro in membros:
            with archive.open(membro) as raw:
                leitor = csv_reader(raw)
                arquivo = _arquivo_de_votos(set(leitor.fieldnames or []), membro, apuracao)
                if arquivo is None:
                    continue
                for numero, linha in enumerate(leitor, start=2):
                    apuracao.diagnostico["linhasLidas"] += 1
                    _apurar_linha(linha, numero, arquivo, apuracao)
    return apuracao.pleitos, apuracao.diagnostico


def _arquivo_de_votos(campos: set[str], membro: str, apuracao: Apuracao) -> ArquivoDeVotos | None:
    col_partido = next(
        (c for c in ("SG_PARTIDO", "SG_PARTIDO_VOTAVEL") if c in campos),
        None,
    )
    col_numero = next(
        (c for c in ("NR_VOTAVEL", "NR_CANDIDATO") if c in campos), None
    )
    if "SQ_CANDIDATO" in campos:
        estrategia = "SQ_CANDIDATO"
    elif col_numero:
        estrategia = f"{col_numero} + SG_UE (pacote antigo, sem SQ)"
    else:
        apuracao.diagnostico["colunasSemIdentificacao"].append(membro)
        return None
    apuracao.diagnostico["estrategias"].add(estrategia)
    col_ue = "SG_UE" if "SG_UE" in campos else None
    return ArquivoDeVotos(estrategia, col_partido, col_numero, col_ue)


def _origem_da_linha(
    linha: dict[str, str], numero: int, tse_para_ibge: dict[str, str]
) -> tuple[int, str, str] | None:
    if clean_label(linha.get("SG_UF")).upper() != UF:
        return None
    if (
        parse_int(linha.get("CD_TIPO_ELEICAO"), "CD_TIPO_ELEICAO", numero)
        != ORDINARY_ELECTION_TYPE
    ):
        return None
    cargo = parse_int(linha.get("CD_CARGO"), "CD_CARGO", numero)
    if cargo not in OFFICES:
        return None
    tse = normalize_code(linha.get("CD_MUNICIPIO"))
    ibge = tse_para_ibge.get(tse)
    if not ibge:
        return None
    return cargo, tse, ibge


def _chave_do_voto(
    linha: dict[str, str], numero: int, arquivo: ArquivoDeVotos, origem: tuple[int, str, str]
) -> str | None:
    cargo, tse, _ = origem
    if arquivo.estrategia == "SQ_CANDIDATO":
        sq = clean_label(linha.get("SQ_CANDIDATO"))
        if not sq or sq.startswith("-"):
            return None
        return f"sq:{sq}"
    bruto = clean_label(linha.get(arquivo.col_numero))
    if not bruto or bruto.startswith("-"):
        return None
    votavel = parse_int(bruto, arquivo.col_numero, numero)
    if votavel <= 0 or 95 <= votavel <= 98:
        return None
    ue = clean_label(linha.get(arquivo.col_ue)).upper() if arquivo.col_ue else ""
    if not ue:
        ue = UF if cargo not in {11, 13} else tse
    return chave_por_numero(cargo, ue, str(votavel))


def _apurar_linha(
    linha: dict[str, str], numero: int, arquivo: ArquivoDeVotos, apuracao: Apuracao
) -> None:
    origem = _origem_da_linha(linha, numero, apuracao.tse_para_ibge)
    if origem is None:
        return
    chave_voto = _chave_do_voto(linha, numero, arquivo, origem)
    if chave_voto is None:
        return
    cargo, tse, ibge = origem
    votos = parse_int(linha.get("QT_VOTOS"), "QT_VOTOS", numero)
    if votos <= 0:
        return
    apuracao.diagnostico["linhasNominais"] += 1
    turno = parse_int(linha.get("NR_TURNO"), "NR_TURNO", numero)
    atual = apuracao.pleito(cargo, turno)
    atual["datasEleicao"].add(clean_label(linha.get("DT_ELEICAO")))
    atual["validosPorMunicipio"][ibge] += votos
    atual["porCandidatura"][chave_voto][ibge] += votos
    atual["totalPorCandidatura"][chave_voto] += votos

    if arquivo.col_partido:
        sigla = clean_label(linha.get(arquivo.col_partido)).upper()
        if sigla and sigla in apuracao.partidos_foco:
            atual["partidoPorMunicipio"][ibge] += votos

    if chave_voto not in apuracao.chaves_alvo:
        return

    atual["focoPorMunicipio"][ibge] += votos
    atual["focoTotal"] += votos
    if apuracao.locais is not None:
        _somar_foco_no_local(linha, numero, (atual, apuracao.locais), (tse, turno, votos))


def _somar_foco_no_local(
    linha: dict[str, str],
    numero: int,
    destino: tuple[dict[str, Any], Locais],
    voto: tuple[str, int, int],
) -> None:
    atual, locais = destino
    tse, turno, votos = voto
    zona = parse_int(linha.get("NR_ZONA"), "NR_ZONA", numero)
    secao = parse_int(linha.get("NR_SECAO"), "NR_SECAO", numero)
    local = locais.get((tse, zona, secao, turno)) or locais.get(
        (tse, zona, secao, 0)
    )
    if local is None:
        atual["secoesSemLocal"] += votos
        return
    atual["focoPorLocal"][local["placeId"]] += votos
    if local["bairroChave"]:
        atual["focoPorBairro"][local["ibgeCode"]][
            local["bairroChave"]
        ] += votos



def consolidar(
    pleito: dict[str, Any],
    alvo: dict[str, Any],
    nomes: dict[str, str],
    locais: dict[tuple[str, int, int, int], dict[str, Any]] | None,
) -> dict[str, Any] | None:
    if pleito["focoTotal"] <= 0:
        return None

    chaves_dela = {f"sq:{alvo['sqCandidato']}"}
    if alvo.get("sgUe") and alvo.get("numero"):
        chaves_dela.add(
            chave_por_numero(alvo["officeCode"], alvo["sgUe"], alvo["numero"])
        )

    ordenadas = sorted(
        pleito["totalPorCandidatura"].items(), key=lambda item: -item[1]
    )
    posicao_estadual = next(
        (i for i, (chave, _) in enumerate(ordenadas, start=1) if chave in chaves_dela),
        None,
    )

    municipios: dict[str, Any] = {}
    for ibge, votos in sorted(pleito["focoPorMunicipio"].items()):
        validos = pleito["validosPorMunicipio"].get(ibge, 0)
        partido = pleito["partidoPorMunicipio"].get(ibge, 0)
        no_municipio = sorted(
            (
                (chave, mapa.get(ibge, 0))
                for chave, mapa in pleito["porCandidatura"].items()
                if mapa.get(ibge, 0) > 0
            ),
            key=lambda item: -item[1],
        )
        posicao = next(
            (
                i
                for i, (chave, _) in enumerate(no_municipio, start=1)
                if chave in chaves_dela
            ),
            None,
        )
        municipios[ibge] = {
            "nome": nomes.get(ibge, ""),
            "votos": votos,
            "validos": validos,
            "percentualValidos": round(votos / validos * 100, 4) if validos else None,
            "votosDoPartido": partido or None,
            "percentualDoPartido": (
                round(votos / partido * 100, 4) if partido else None
            ),
            "posicaoNoMunicipio": posicao,
            "candidaturasComVoto": len(no_municipio),
        }

    ordenados = sorted(
        (dados["votos"] for dados in municipios.values()), reverse=True
    )
    total = pleito["focoTotal"]
    concentracao = {
        f"top{n}": round(sum(ordenados[:n]) / total * 100, 2) for n in TOPO_CONCENTRACAO
    }

    bairros = {
        ibge: {
            chave: votos
            for chave, votos in sorted(
                mapa.items(), key=lambda item: -item[1]
            )
        }
        for ibge, mapa in pleito["focoPorBairro"].items()
    }

    return {
        "id": pleito["id"],
        "electionYear": pleito["electionYear"],
        "officeCode": pleito["officeCode"],
        "officeName": pleito["officeName"],
        "round": pleito["round"],
        "electionDates": sorted(d for d in pleito["datasEleicao"] if d),
        "candidatura": {
            chave: alvo[chave]
            for chave in (
                "sqCandidato",
                "nomeCompleto",
                "nomeUrna",
                "partido",
                "numero",
                "situacaoCandidatura",
                "resultado",
            )
        },
        "votosNoEstado": total,
        "posicaoNoEstado": posicao_estadual,
        "candidaturasNoPleito": len(pleito["totalPorCandidatura"]),
        "municipiosComVoto": len(municipios),
        "concentracaoPercentual": concentracao,
        "votosSemLocalDeVotacao": pleito["secoesSemLocal"],
        "temRecorteSubmunicipal": bool(pleito["focoPorLocal"]),
        "municipios": municipios,
        "locais": dict(sorted(pleito["focoPorLocal"].items())) or None,
        "bairros": bairros or None,
    }


def escrever(payload: dict[str, Any], destino: Path) -> None:
    write_json_atomic(payload, destino)


def parse_args() -> argparse.Namespace:
    raiz = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--nome", required=True, help="Nome completo como no TSE.")
    parser.add_argument("--slug", help="Nome do arquivo de saída (padrão: do --nome).")
    parser.add_argument(
        "--partido",
        help="Sigla para desempatar homônimos (ex.: PT). Necessário quando o "
        "mesmo nome aparece em mais de uma candidatura no mesmo cargo e ano.",
    )
    parser.add_argument(
        "--sq",
        nargs="+",
        default=[],
        help="SQ_CANDIDATO específicos, quando nem o partido desempata.",
    )
    parser.add_argument("--sections-dir", type=Path, required=True)
    parser.add_argument("--candidates-dir", type=Path, required=True)
    parser.add_argument(
        "--places-dir",
        type=Path,
        help="Pasta com eleitorado_local_votacao_<ano>.zip. Sem ela, sai só o "
        "recorte municipal — o submunicipal é silenciosamente impossível, "
        "então o resumo avisa quais anos ficaram sem.",
    )
    parser.add_argument("--anos", type=int, nargs="+", required=True)
    parser.add_argument(
        "--electorate-file", type=Path, default=raiz / "src" / "data" / "electorate.json"
    )
    parser.add_argument(
        "--output-dir", type=Path, default=raiz / "src" / "data" / "candidato"
    )
    parser.add_argument(
        "--expected-municipalities",
        type=int,
        default=MUNICIPIOS,
        help="Cobertura municipal exigida. Só mude para rodar sobre o fixture "
        "sintético de testes; a produção usa o valor de scripts/estado.py.",
    )
    parser.add_argument("--dry-run", action="store_true")
    return parser.parse_args()


@dataclass
class Resultado:
    todos: list[dict[str, Any]] = field(default_factory=list)
    anos_sem_dado: list[str] = field(default_factory=list)
    anos_sem_locais: list[int] = field(default_factory=list)


def _candidaturas_do_ano(
    args: argparse.Namespace, ano: int, cadastro: Path
) -> list[dict[str, Any]]:
    candidaturas = localizar_candidaturas(cadastro, ano, args.nome)
    if args.sq:
        candidaturas = [c for c in candidaturas if c["sqCandidato"] in set(args.sq)]
    elif args.partido:
        alvo_partido = args.partido.strip().upper()
        candidaturas = [c for c in candidaturas if c["partido"] == alvo_partido]
    return candidaturas


def _exigir_desempate(
    args: argparse.Namespace, ano: int, candidaturas: list[dict[str, Any]]
) -> None:
    por_cargo: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for candidatura in candidaturas:
        por_cargo[candidatura["officeCode"]].append(candidatura)
    ambiguos = {
        cargo: lista for cargo, lista in por_cargo.items() if len(lista) > 1
    }
    if not ambiguos:
        return
    linhas = [
        f"Mais de uma candidatura com o nome {args.nome!r} em {ano}:"
    ]
    for cargo, lista in sorted(ambiguos.items()):
        for candidatura in lista:
            linhas.append(
                f"  {OFFICES.get(cargo, cargo)}: SQ={candidatura['sqCandidato']} "
                f"· {candidatura['partido']} {candidatura['numero']} "
                f"· urna {candidatura['nomeUrna']!r}"
            )
    linhas.append(
        "São pessoas diferentes. Desempate com --partido SIGLA ou "
        "--sq SQ_CANDIDATO [SQ_CANDIDATO ...]."
    )
    raise SystemExit("\n".join(linhas))


def _locais_do_ano(
    args: argparse.Namespace, ano: int, tse_para_ibge: dict[str, str], resultado: Resultado
) -> Locais | None:
    if not args.places_dir:
        return None
    arquivo_locais = args.places_dir / f"eleitorado_local_votacao_{ano}.zip"
    if not arquivo_locais.is_file():
        resultado.anos_sem_locais.append(ano)
        return None
    locais = carregar_locais(arquivo_locais, tse_para_ibge)
    print(f"  cadastro de locais: {len(locais):,} seções mapeadas")
    return locais


def _avisar_identificacao(diagnostico: dict[str, Any]) -> list[str]:
    estrategias = sorted(diagnostico["estrategias"])
    if estrategias and estrategias != ["SQ_CANDIDATO"]:
        print(f"  identificação da candidatura: {', '.join(estrategias)}")
    if diagnostico["colunasSemIdentificacao"]:
        print(
            "  ALERTA: sem SQ_CANDIDATO nem número de urna em "
            f"{', '.join(diagnostico['colunasSemIdentificacao'])} — "
            "esses arquivos ficaram de fora."
        )
    return estrategias


def _consolidar_ano(
    pleitos: dict[str, dict[str, Any]],
    candidaturas: list[dict[str, Any]],
    referencias: tuple[dict[str, str], Locais | None],
    resultado: Resultado,
) -> int:
    nomes, locais = referencias
    pleitos_do_ano = 0
    for pleito in pleitos.values():
        alvo = next(
            (
                c
                for c in candidaturas
                if c["officeCode"] == pleito["officeCode"]
            ),
            None,
        )
        if alvo is None:
            continue
        consolidado = consolidar(pleito, alvo, nomes, locais)
        if consolidado is None:
            continue
        resultado.todos.append(consolidado)
        pleitos_do_ano += 1
        print(
            f"  {consolidado['id']} {consolidado['officeName']} "
            f"turno {consolidado['round']}: {consolidado['votosNoEstado']:,} votos "
            f"· {consolidado['municipiosComVoto']} municípios "
            f"· {consolidado['posicaoNoEstado']}º no estado "
            f"· top5 = {consolidado['concentracaoPercentual']['top5']}%"
            + (
                f" · {len(consolidado['locais'] or {})} locais"
                if consolidado["temRecorteSubmunicipal"]
                else ""
            )
        )
    return pleitos_do_ano


def _avisar_ano_vazio(
    ano: int,
    secoes: Path,
    candidaturas: list[dict[str, Any]],
    leitura: tuple[dict[str, Any], list[str]],
) -> str:
    diagnostico, estrategias = leitura
    cargos = ", ".join(sorted({c["officeName"] for c in candidaturas}))
    print(
        f"  ALERTA: nenhum voto casou em {ano}. "
        f"{diagnostico['linhasLidas']:,} linhas lidas, "
        f"{diagnostico['linhasNominais']:,} nominais de {UF}. "
        f"Chave usada: {', '.join(estrategias) or 'nenhuma'}."
    )
    for candidatura in candidaturas:
        print(
            f"    procurado: SQ={candidatura['sqCandidato']} · "
            f"UE={candidatura['sgUe']} · nº {candidatura['numero']} · "
            f"cargo {candidatura['officeCode']}"
        )
    return (
        f"{ano} (candidatura de {cargos} localizada no cadastro, mas "
        f"nenhum voto casou com ela em {secoes.name})"
    )


def _processar_ano(
    args: argparse.Namespace,
    ano: int,
    municipios: tuple[dict[str, str], dict[str, str]],
    resultado: Resultado,
) -> None:
    tse_para_ibge, nomes = municipios
    cadastro = args.candidates_dir / f"consulta_cand_{ano}.zip"
    secoes = args.sections_dir / f"votacao_secao_{ano}_{UF}.zip"
    if not cadastro.is_file():
        resultado.anos_sem_dado.append(f"{ano} (falta {cadastro.name})")
        return
    if not secoes.is_file():
        resultado.anos_sem_dado.append(f"{ano} (falta {secoes.name})")
        return

    candidaturas = _candidaturas_do_ano(args, ano, cadastro)
    if not candidaturas:
        resultado.anos_sem_dado.append(f"{ano} (sem candidatura registrada para o nome)")
        return
    _exigir_desempate(args, ano, candidaturas)

    print(f"\n=== {ano} ===")
    for candidatura in candidaturas:
        print(
            f"  candidatura: {candidatura['nomeCompleto']} "
            f"({candidatura['nomeUrna']}, {candidatura['partido']} "
            f"{candidatura['numero']}) · {candidatura['officeName']} "
            f"· {candidatura['resultado'] or 'situação não informada'}"
        )

    locais = _locais_do_ano(args, ano, tse_para_ibge, resultado)
    alvos_por_sq = {c["sqCandidato"]: c for c in candidaturas}
    pleitos, diagnostico = apurar(
        secoes, ano, alvos_por_sq, tse_para_ibge, locais
    )
    estrategias = _avisar_identificacao(diagnostico)
    if _consolidar_ano(pleitos, candidaturas, (nomes, locais), resultado) == 0:
        aviso = _avisar_ano_vazio(ano, secoes, candidaturas, (diagnostico, estrategias))
        resultado.anos_sem_dado.append(aviso)


def _montar_payload(args: argparse.Namespace, slug: str, resultado: Resultado) -> dict[str, Any]:
    todos = resultado.todos
    return {
        "metadata": {
            "schemaVersion": SCHEMA_VERSION,
            "state": UF,
            "nomeConsultado": args.nome,
            "slug": slug,
            "processedAtUtc": datetime.now(UTC).isoformat(timespec="seconds"),
            "pleitos": len(todos),
            "anos": sorted({p["electionYear"] for p in todos}),
            "cargos": sorted({p["officeName"] for p in todos}),
            "anosSemDado": resultado.anos_sem_dado,
            "anosSemCadastroDeLocais": resultado.anos_sem_locais,
            "source": "Tribunal Superior Eleitoral — Dados Abertos",
            "sourceUrl": SECTIONS_URL,
            "candidatesUrl": CANDIDATES_URL,
            "privacyLevel": "Resultados públicos agregados; nenhum dado de eleitor.",
        },
        "contests": todos,
    }


def _resumo_final(payload: dict[str, Any], resultado: Resultado) -> None:
    print(f"\nResumo: {len(resultado.todos)} pleitos, anos {payload['metadata']['anos']}.")
    if resultado.anos_sem_dado:
        print("ALERTA: anos sem dado processado:")
        for aviso in resultado.anos_sem_dado:
            print(f"  - {aviso}")
    if resultado.anos_sem_locais:
        print(
            f"ALERTA: sem cadastro de locais em {resultado.anos_sem_locais} — esses anos saem "
            "só com recorte municipal, sem bairro."
        )


def main() -> None:
    args = parse_args()
    municipios = carregar_municipios(
        args.electorate_file.resolve(), args.expected_municipalities
    )
    slug = args.slug or normalizar(args.nome).lower().replace(" ", "-")
    resultado = Resultado()
    for ano in sorted(set(args.anos)):
        _processar_ano(args, ano, municipios, resultado)

    if not resultado.todos:
        raise SystemExit(
            "Nenhuma votação encontrada. Confira o --nome exatamente como o TSE "
            "registra e se os pacotes dos anos pedidos estão nas pastas informadas."
        )

    resultado.todos.sort(key=lambda p: (-p["electionYear"], p["officeCode"], p["round"]))
    payload = _montar_payload(args, slug, resultado)
    destino = args.output_dir.resolve() / f"{slug}.json"
    if args.dry_run:
        print(f"\n--dry-run: nada gravado (seria {destino}).")
    else:
        escrever(payload, destino)
        print(f"\nJSON gerado: {destino}")
    _resumo_final(payload, resultado)


if __name__ == "__main__":
    main()
