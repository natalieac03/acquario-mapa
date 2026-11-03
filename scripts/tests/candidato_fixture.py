#!/usr/bin/env python3
"""Fixture SINTÉTICO da trajetória de uma candidatura em foco.

Nada aqui é dado oficial. Reproduz, em miniatura, o que o
`process_candidato_foco.py` precisa acertar numa carreira real:

* **dois cargos diferentes em anos diferentes** — proporcional (Deputada
  Estadual, 2018) e majoritário municipal (Prefeita, 2020) — porque os
  denominadores e o significado do ranking mudam entre eles;
* **duas candidaturas homônimas de partidos distintos**, para provar que o
  casamento é por SQ_CANDIDATO vindo do cadastro, e não por nome solto na
  planilha de votos;
* **um município onde ela é a mais votada e outro onde é a segunda**, exercitando
  a posição por município;
* **voto do próprio partido maior que o nominal dela**, para o percentual do
  partido não sair 100% por acidente;
* **uma seção fora do cadastro de locais**, cujos votos precisam ser contados
  como "sem local" em vez de sumirem;
* **um ano sem cadastro de locais**, que deve sair só com recorte municipal e
  ser declarado no alerta.

Uso:

    python3 scripts/tests/candidato_fixture.py
    python3 scripts/process_candidato_foco.py \\
        --nome "MARIA DE TESTE" \\
        --partido PT \\
        --sections-dir scripts/tests/fixtures/candidato \\
        --candidates-dir scripts/tests/fixtures/candidato \\
        --places-dir scripts/tests/fixtures/candidato \\
        --electorate-file scripts/tests/fixtures/candidato/electorate-fixture.json \\
        --anos 2018 2020 \\
        --expected-municipalities 2 \\
        --output-dir scripts/tests/fixtures/candidato/out
    python3 scripts/tests/candidato_fixture.py \
        --check scripts/tests/fixtures/candidato/out/maria-de-teste.json
"""

# Contratos que o ESPERADO (conferido à mão) fixa, além dos da docstring (que é o --help):
# - Municípios A (ela é a mais votada) e B (a segunda) têm códigos fictícios de teste.
# - Homônima de outro partido nunca é somada (casamento por SQ_CANDIDATO); se 2018 der 600, foi.
# - Posição no município é entre TODAS as candidaturas com voto, não só as do partido.
# - "Percentual do partido" é a fatia dela dentro do partido: o denominador inclui os
#   correligionários (B: 100 de 300 -> 33,33%, não 100%).
# - SG_UE dá escopo ao número de urna: sigla do estado nos cargos estaduais/federais, código TSE
#   do município nos municipais.
# - Formato antigo (2014 e antes) identifica o voto SÓ pelo número de urna, sem SQ_CANDIDATO nem
#   sigla: percentual do partido sai None, nunca 0; branco (95) e nulo (96) não entram nos válidos.
# - 2012 municipal antigo: o "13" de Prefeito existe em toda cidade; só os votos do município
#   dela contam (somar os da outra pessoa daria 1.200 com cara de verdade).
# - 2020 (Prefeita) não tem cadastro de locais: sai só o recorte municipal.

from __future__ import annotations

import argparse
import csv
import io
import json
import sys
from pathlib import Path
from typing import NamedTuple
from zipfile import ZIP_DEFLATED, ZipFile

UF = "GO"
SOURCE_ENCODING = "latin-1"

MUN_A, IBGE_A = "90001", "5200001"
MUN_B, IBGE_B = "90002", "5200002"

SQ_FOCO = "700001"
SQ_HOMONIMA = "700002"
SQ_RIVAL = "700003"

CAND_COLS = [
    "ANO_ELEICAO", "SG_UF", "SG_UE", "CD_CARGO", "SQ_CANDIDATO", "NR_CANDIDATO",
    "NM_CANDIDATO", "NM_URNA_CANDIDATO", "SG_PARTIDO", "NM_PARTIDO",
    "DS_SITUACAO_CANDIDATURA", "DS_SIT_TOT_TURNO",
]
VOTO_COLS = [
    "DT_GERACAO", "ANO_ELEICAO", "CD_TIPO_ELEICAO", "NR_TURNO", "DT_ELEICAO",
    "SG_UF", "CD_MUNICIPIO", "NR_ZONA", "NR_SECAO", "CD_CARGO", "NR_VOTAVEL",
    "NM_VOTAVEL", "SQ_CANDIDATO", "SG_PARTIDO", "QT_VOTOS",
]
VOTO_COLS_ANTIGO = [
    "DT_GERACAO", "ANO_ELEICAO", "CD_TIPO_ELEICAO", "NR_TURNO", "DT_ELEICAO",
    "SG_UF", "SG_UE", "CD_MUNICIPIO", "NR_ZONA", "NR_SECAO", "CD_CARGO",
    "NR_VOTAVEL", "NM_VOTAVEL", "QT_VOTOS",
]
LOCAL_COLS = [
    "AA_ELEICAO", "NR_TURNO", "SG_UF", "CD_MUNICIPIO", "NM_MUNICIPIO", "NR_ZONA",
    "NR_SECAO", "NR_LOCAL_VOTACAO", "NM_LOCAL_VOTACAO", "NM_BAIRRO",
]


def grava_zip(caminho: Path, membro: str, colunas: list[str], linhas: list[dict]) -> None:
    caminho.parent.mkdir(parents=True, exist_ok=True)
    buffer = io.StringIO()
    escritor = csv.DictWriter(
        buffer, fieldnames=colunas, delimiter=";", quotechar='"',
        quoting=csv.QUOTE_ALL, lineterminator="\r\n",
    )
    escritor.writeheader()
    escritor.writerows({c: linha.get(c, "") for c in colunas} for linha in linhas)
    with ZipFile(caminho, "w", ZIP_DEFLATED) as arquivo:
        arquivo.writestr(membro, buffer.getvalue().encode(SOURCE_ENCODING))


class Pleito(NamedTuple):
    ano: int
    cargo: int
    turno: int = 1


class Secao(NamedTuple):
    municipio: str
    zona: int
    secao: int


def cand(pleito, sq, nomes, legenda, resultado, ue=None):
    ano, cargo, _turno = pleito
    nome, urna = nomes
    partido, numero = legenda
    return {
        "ANO_ELEICAO": str(ano), "SG_UF": UF,
        "SG_UE": ue if ue is not None else (MUN_A if cargo in (11, 13) else UF),
        "CD_CARGO": str(cargo),
        "SQ_CANDIDATO": sq, "NR_CANDIDATO": numero, "NM_CANDIDATO": nome,
        "NM_URNA_CANDIDATO": urna, "SG_PARTIDO": partido, "NM_PARTIDO": partido,
        "DS_SITUACAO_CANDIDATURA": "APTO", "DS_SIT_TOT_TURNO": resultado,
    }


def voto_antigo(pleito, onde, numero, nome, votos, ue=None):
    ano, cargo, turno = pleito
    municipio, zona, secao = onde
    return {
        "DT_GERACAO": "01/01/2026", "ANO_ELEICAO": str(ano), "CD_TIPO_ELEICAO": "2",
        "NR_TURNO": str(turno), "DT_ELEICAO": f"05/10/{ano}", "SG_UF": UF,
        "SG_UE": ue if ue is not None else (municipio if cargo in (11, 13) else UF),
        "CD_MUNICIPIO": municipio, "NR_ZONA": str(zona), "NR_SECAO": str(secao),
        "CD_CARGO": str(cargo), "NR_VOTAVEL": str(numero), "NM_VOTAVEL": nome,
        "QT_VOTOS": str(votos),
    }


def voto(pleito, onde, sq, partido, votos):
    ano, cargo, turno = pleito
    municipio, zona, secao = onde
    return {
        "DT_GERACAO": "01/01/2026", "ANO_ELEICAO": str(ano), "CD_TIPO_ELEICAO": "2",
        "NR_TURNO": str(turno), "DT_ELEICAO": f"07/10/{ano}", "SG_UF": UF,
        "CD_MUNICIPIO": municipio, "NR_ZONA": str(zona), "NR_SECAO": str(secao),
        "CD_CARGO": str(cargo), "NR_VOTAVEL": "13", "NM_VOTAVEL": "TESTE",
        "SQ_CANDIDATO": sq, "SG_PARTIDO": partido, "QT_VOTOS": str(votos),
    }


def local(ano, onde, numero, nome, bairro):
    municipio, zona, secao = onde
    return {
        "AA_ELEICAO": str(ano), "NR_TURNO": "1", "SG_UF": UF,
        "CD_MUNICIPIO": municipio, "NM_MUNICIPIO": "TESTELANDIA",
        "NR_ZONA": str(zona), "NR_SECAO": str(secao),
        "NR_LOCAL_VOTACAO": numero, "NM_LOCAL_VOTACAO": nome, "NM_BAIRRO": bairro,
    }


ESPERADO = {
    "2018-7-1": {
        "votosNoEstado": 300,
        "posicaoNoEstado": 1,
        "municipios": {
            IBGE_A: {"votos": 200, "posicaoNoMunicipio": 2, "percentualDoPartido": 80.0},
            IBGE_B: {"votos": 100, "posicaoNoMunicipio": 2, "percentualDoPartido": 33.3333},
        },
        "bairros": {IBGE_A: {"CENTRO": 120, "VILA NOVA": 80}},
        "votosSemLocalDeVotacao": 0,
    },
    "2020-11-1": {
        "votosNoEstado": 150,
        "posicaoNoEstado": 2,
        "temRecorteSubmunicipal": False,
    },
    "2014-7-1": {
        "votosNoEstado": 340,
        "posicaoNoEstado": 2,
        "votosSemLocalDeVotacao": 0,
        "municipios": {
            IBGE_A: {
                "votos": 250,
                "posicaoNoMunicipio": 1,
                "percentualValidos": 80.6452,
                "percentualDoPartido": None,
                "votosDoPartido": None,
            },
            IBGE_B: {"votos": 90, "posicaoNoMunicipio": 2},
        },
        "bairros": {IBGE_A: {"CENTRO": 150, "VILA NOVA": 100}},
    },
    "2012-11-1": {
        "votosNoEstado": 500,
        "municipios": {IBGE_A: {"votos": 500, "posicaoNoMunicipio": 1}},
    },
}


def build(destino: Path) -> None:
    destino.mkdir(parents=True, exist_ok=True)

    (destino / "electorate-fixture.json").write_text(
        json.dumps(
            {
                "metadata": {"state": UF, "municipalityCount": 2},
                "municipalities": {
                    IBGE_A: {"ibgeCode": IBGE_A, "tseCode": MUN_A, "name": "Testelândia"},
                    IBGE_B: {"ibgeCode": IBGE_B, "tseCode": MUN_B, "name": "Vila Fixture"},
                },
            },
            ensure_ascii=False, indent=2,
        ) + "\n",
        encoding="utf-8",
    )

    grava_zip(
        destino / "consulta_cand_2018.zip", "consulta_cand_2018_GO.csv", CAND_COLS,
        [
            cand(Pleito(2018, 7), SQ_FOCO, ("MARIA DE TESTE", "MARIA"), ("PT", "13111"), "ELEITO"),
            cand(
                Pleito(2018, 7), SQ_HOMONIMA, ("MARIA DE TESTE", "MARIA T"), ("PL", "22222"),
                "NAO ELEITO",
            ),
            cand(Pleito(2018, 7), SQ_RIVAL, ("JOAO RIVAL", "JOAO"), ("PT", "13999"), "ELEITO"),
        ],
    )
    grava_zip(
        destino / "votacao_secao_2018_GO.zip", "votacao_secao_2018_GO.csv", VOTO_COLS,
        [
            voto(Pleito(2018, 7, 1), Secao(MUN_A, 1, 10), SQ_FOCO, "PT", 120),
            voto(Pleito(2018, 7, 1), Secao(MUN_A, 1, 20), SQ_FOCO, "PT", 80),
            voto(Pleito(2018, 7, 1), Secao(MUN_A, 1, 10), SQ_RIVAL, "PT", 50),
            voto(Pleito(2018, 7, 1), Secao(MUN_A, 1, 10), SQ_HOMONIMA, "PL", 300),
            voto(Pleito(2018, 7, 1), Secao(MUN_B, 2, 30), SQ_FOCO, "PT", 100),
            voto(Pleito(2018, 7, 1), Secao(MUN_B, 2, 30), SQ_RIVAL, "PT", 200),
        ],
    )
    grava_zip(
        destino / "eleitorado_local_votacao_2018.zip",
        "eleitorado_local_votacao_2018.csv", LOCAL_COLS,
        [
            local(2018, Secao(MUN_A, 1, 10), "1001", "ESCOLA CENTRO", "CENTRO"),
            local(2018, Secao(MUN_A, 1, 20), "1002", "ESCOLA VILA", "VILA NOVA"),
            local(2018, Secao(MUN_B, 2, 30), "2001", "ESCOLA B", "BAIRRO B"),
        ],
    )

    grava_zip(
        destino / "consulta_cand_2020.zip", "consulta_cand_2020_GO.csv", CAND_COLS,
        [
            cand(Pleito(2020, 11), SQ_FOCO, ("MARIA DE TESTE", "MARIA"), ("PT", "13"), "2 TURNO"),
            cand(Pleito(2020, 11), SQ_RIVAL, ("JOAO RIVAL", "JOAO"), ("PL", "22"), "ELEITO"),
        ],
    )
    grava_zip(
        destino / "votacao_secao_2020_GO.zip", "votacao_secao_2020_GO.csv", VOTO_COLS,
        [
            voto(Pleito(2020, 11, 1), Secao(MUN_A, 1, 10), SQ_FOCO, "PT", 150),
            voto(Pleito(2020, 11, 1), Secao(MUN_A, 1, 10), SQ_RIVAL, "PL", 400),
        ],
    )

    grava_zip(
        destino / "consulta_cand_2014.zip", "consulta_cand_2014_GO.csv", CAND_COLS,
        [
            cand(Pleito(2014, 7), "700101", ("MARIA DE TESTE", "MARIA"), ("PT", "13111"), "ELEITO"),
            cand(Pleito(2014, 7), "700102", ("JOAO RIVAL", "JOAO"), ("PT", "13999"), "ELEITO"),
        ],
    )
    grava_zip(
        destino / "votacao_secao_2014_GO.zip", "votacao_secao_2014_GO.csv",
        VOTO_COLS_ANTIGO,
        [
            voto_antigo(Pleito(2014, 7, 1), Secao(MUN_A, 1, 10), 13111, "MARIA", 150),
            voto_antigo(Pleito(2014, 7, 1), Secao(MUN_A, 1, 20), 13111, "MARIA", 100),
            voto_antigo(Pleito(2014, 7, 1), Secao(MUN_A, 1, 10), 13999, "JOAO", 60),
            voto_antigo(Pleito(2014, 7, 1), Secao(MUN_B, 2, 30), 13111, "MARIA", 90),
            voto_antigo(Pleito(2014, 7, 1), Secao(MUN_B, 2, 30), 13999, "JOAO", 400),
            voto_antigo(Pleito(2014, 7, 1), Secao(MUN_A, 1, 10), 95, "BRANCO", 200),
            voto_antigo(Pleito(2014, 7, 1), Secao(MUN_A, 1, 10), 96, "NULO", 100),
        ],
    )
    grava_zip(
        destino / "eleitorado_local_votacao_2014.zip",
        "eleitorado_local_votacao_2014.csv", LOCAL_COLS,
        [
            local(2014, Secao(MUN_A, 1, 10), "1001", "ESCOLA CENTRO", "CENTRO"),
            local(2014, Secao(MUN_A, 1, 20), "1002", "ESCOLA VILA", "VILA NOVA"),
            local(2014, Secao(MUN_B, 2, 30), "2001", "ESCOLA B", "BAIRRO B"),
        ],
    )

    grava_zip(
        destino / "consulta_cand_2012.zip", "consulta_cand_2012_GO.csv", CAND_COLS,
        [
            cand(Pleito(2012, 11), "700201", ("MARIA DE TESTE", "MARIA"), ("PT", "13"),
                 "NAO ELEITO", ue=MUN_A),
            cand(Pleito(2012, 11), "700202", ("ANA OUTRA", "ANA"), ("PT", "13"), "ELEITO",
                 ue=MUN_B),
            cand(Pleito(2012, 11), "700203", ("JOAO RIVAL", "JOAO"), ("PL", "22"), "ELEITO",
                 ue=MUN_A),
        ],
    )
    grava_zip(
        destino / "votacao_secao_2012_GO.zip", "votacao_secao_2012_GO.csv",
        VOTO_COLS_ANTIGO,
        [
            voto_antigo(Pleito(2012, 11, 1), Secao(MUN_A, 1, 10), 13, "MARIA", 500),
            voto_antigo(Pleito(2012, 11, 1), Secao(MUN_A, 1, 10), 22, "JOAO", 300),
            voto_antigo(Pleito(2012, 11, 1), Secao(MUN_B, 2, 30), 13, "ANA", 700),
        ],
    )


def _conferir_municipios(pleito_id: str, esperado: dict, pleito: dict) -> list[str]:
    falhas: list[str] = []
    for ibge, valores in esperado.get("municipios", {}).items():
        real = pleito["municipios"].get(ibge)
        if real is None:
            falhas.append(f"{pleito_id}: município {ibge} ausente")
            continue
        for chave, valor in valores.items():
            if real.get(chave) != valor:
                falhas.append(
                    f"{pleito_id}.{ibge}.{chave}: {real.get(chave)} != {valor}"
                )
    return falhas


def _conferir_pleito(pleito_id: str, esperado: dict, pleito: dict) -> list[str]:
    falhas: list[str] = []
    for chave in ("votosNoEstado", "posicaoNoEstado", "votosSemLocalDeVotacao",
                  "temRecorteSubmunicipal"):
        if chave in esperado and pleito.get(chave) != esperado[chave]:
            falhas.append(
                f"{pleito_id}.{chave}: {pleito.get(chave)} != {esperado[chave]}"
            )
    falhas.extend(_conferir_municipios(pleito_id, esperado, pleito))
    for ibge, bairros in esperado.get("bairros", {}).items():
        real = (pleito.get("bairros") or {}).get(ibge)
        if real != bairros:
            falhas.append(f"{pleito_id}.bairros[{ibge}]: {real} != {bairros}")
    return falhas


def check(caminho: Path) -> int:
    falhas: list[str] = []
    payload = json.loads(caminho.read_text(encoding="utf-8"))
    pleitos = {p["id"]: p for p in payload["contests"]}

    for pleito_id, esperado in ESPERADO.items():
        pleito = pleitos.get(pleito_id)
        if pleito is None:
            falhas.append(f"faltou o pleito {pleito_id}")
            continue
        falhas.extend(_conferir_pleito(pleito_id, esperado, pleito))

    total_2018 = pleitos.get("2018-7-1", {}).get("votosNoEstado")
    if total_2018 == 600:
        falhas.append("a homônima do PL foi somada: o casamento não é por SQ_CANDIDATO")

    if falhas:
        print("FALHOU:")
        for falha in falhas:
            print(f"  - {falha}")
        return 1

    print("Fixture de candidatura: trajetória confere em todos os pleitos.")
    print("  2018 Deputada Estadual: 300 votos, 1ª no estado, 80% do PT no município A")
    print("  2018 bairros: Centro 120 · Vila Nova 80")
    print("  2020 Prefeita: 150 votos, 2ª — sem cadastro de locais, só recorte municipal")
    print("  homônima de outro partido corretamente ignorada")
    print("  2014 (pacote antigo, sem SQ_CANDIDATO): 340 votos pelo número de urna,")
    print("       branco e nulo fora do denominador, bairros preservados")
    print("  2012 (cargo municipal, formato antigo): 500 votos — o '13' da outra")
    print("       cidade NÃO foi somado")
    return 0


def main() -> None:
    padrao = Path(__file__).resolve().parent / "fixtures" / "candidato"
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", type=Path, default=padrao)
    parser.add_argument("--check", type=Path)
    args = parser.parse_args()

    if args.check:
        sys.exit(check(args.check.resolve()))
    build(args.target.resolve())
    print(f"Fixture de candidatura gerado em: {args.target.resolve()}")


if __name__ == "__main__":
    main()
