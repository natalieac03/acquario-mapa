#!/usr/bin/env python3
"""Fixture SINTÉTICO no formato dos arquivos de seção e de locais do TSE (process_tse_sections.py).

Valores inventados no formato do TSE (CSV ISO-8859-1, ";", aspas); só os códigos TSE/IBGE dos dois
municípios vêm de src/data/electorate.json. Cobre: Presidente (pacote BR) e Governador (UF) de
2022; 3 locais, 6 seções, 2 municípios, 3 siglas; duas candidaturas da mesma sigla na seção
(somam); seção fora do cadastro (votos órfãos, dentro do limite de 2%); linhas suplementares, de
outra UF, outro cargo e branco/nulo, com votos absurdos (descartadas e contadas); local de outra
UF no cadastro (filtro de SG_UF); sigla fora do party-spectrum.json (alerta); par com zero
(omitido); local sem coordenada (-1), sem bairro, CEP de 5 dígitos; coordenada divergente na
seção 2 do local 1015 (contada, sem quebrar). Cadastros "atual" (NM_BAIRRO, NR_LATITUDE/LONGITUDE,
QT_ELEITOR) e "legado" (DS_BAIRRO, sem coordenadas nem eleitorado) testam a detecção de colunas.
Tuplas: SECTIONS (TSE, zona, seção, local, eleitorado); PLACES (nome, endereço, bairro, CEP, lat,
lon); VOTES (cargo, TSE, zona, seção, candidatura, votos); DISCARDED + (tipo, UF, votável, nome).
expected_votes não usa o processador. Uso: gere, rode o processador sobre fixtures/polling, --check.
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any, NamedTuple
from zipfile import ZIP_DEFLATED, ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from estado import CAPITAL_IBGE  # noqa: E402
from estado import UF as STATE  # noqa: E402


def _dois_codigos_tse() -> tuple[str, str]:
    """Capital e o maior município depois dela, da base eleitoral real do estado."""
    base = json.loads(
        (Path(__file__).resolve().parents[2] / "src" / "data" / "electorate.json").read_text(
            encoding="utf-8"
        )
    )["municipalities"]
    outro = max(
        (municipio for codigo, municipio in base.items() if codigo != CAPITAL_IBGE),
        key=lambda municipio: municipio["electorate"],
    )
    return str(base[CAPITAL_IBGE]["tseCode"]), str(outro["tseCode"])


TSE_A, TSE_B = _dois_codigos_tse()
SOURCE_ENCODING = "latin-1"
YEAR = 2022
GENERATION_DATE = "01/01/2026"
ELECTION_DATE = "02/10/2022"
ELECTION_CODE = "544"
OFFICES = {1: "Presidente", 3: "Governador"}
MUNICIPALITIES = (TSE_A, TSE_B)
PARTIES = {
    "PT": ("13", "Partido dos Trabalhadores"),
    "PL": ("22", "Partido Liberal"),
    "PXS": ("99", "Partido Sintetico de Teste"),
}

SECTIONS = (
    (TSE_A, 1, 1, 1015, 700),
    (TSE_A, 1, 2, 1015, 690),
    (TSE_A, 1, 3, 1023, 640),
    (TSE_A, 1, 4, 1023, 630),
    (TSE_B, 10, 101, 2010, 610),
    (TSE_B, 10, 102, 2010, 600),
)

PLACES = {
    (TSE_A, 1, 1015): (
        "ESCOLA ESTADUAL SINTETICA ALFA",
        "RUA SINTETICA 3, 1000",
        "SETOR CENTRAL",
        "74023010",
        "-16.67990",
        "-49.25540",
    ),
    (TSE_A, 1, 1023): (
        "ESCOLA MUNICIPAL SINTETICA BETA",
        "AVENIDA SINTETICA, 250",
        "#NULO#",
        "74230",
        "-16.70120",
        "-49.27100",
    ),
    (TSE_B, 10, 2010): (
        "COLEGIO SINTETICO GAMA",
        "RUA SINTETICA DAS FLORES, 77",
        "JUNDIAÍ",
        "75110210",
        "-1",
        "-1",
    ),
}

DIVERGENT_COORDINATES = {(TSE_A, 1, 2): ("-16.68000", "-49.25550")}

ORPHAN_SECTION = (TSE_A, 1, 9)

CANDIDATES = {
    (1, "PT"): ("280000000001", "13", "Candidata Sintetica Um"),
    (1, "PT2"): ("280000000002", "13", "Candidato Sintetico Dois"),
    (1, "PL"): ("280000000003", "22", "Candidato Sintetico Tres"),
    (1, "PXS"): ("280000000004", "99", "Candidata Sintetica Quatro"),
    (3, "PT"): ("210000000011", "13", "Candidato Sintetico Cinco"),
    (3, "PL"): ("210000000012", "22", "Candidata Sintetica Seis"),
    (3, "PXS"): ("210000000013", "99", "Candidato Sintetico Sete"),
}

VOTES = (
    (1, TSE_A, 1, 1, "PT", 320),
    (1, TSE_A, 1, 1, "PT2", 40),
    (1, TSE_A, 1, 1, "PL", 280),
    (1, TSE_A, 1, 1, "PXS", 12),
    (1, TSE_A, 1, 2, "PT", 300),
    (1, TSE_A, 1, 2, "PL", 310),
    (1, TSE_A, 1, 2, "PXS", 0),
    (1, TSE_A, 1, 3, "PT", 210),
    (1, TSE_A, 1, 3, "PL", 340),
    (1, TSE_A, 1, 3, "PXS", 8),
    (1, TSE_A, 1, 4, "PT", 190),
    (1, TSE_A, 1, 4, "PL", 360),
    (1, TSE_A, 1, 4, "PXS", 5),
    (1, TSE_B, 10, 101, "PT", 150),
    (1, TSE_B, 10, 101, "PL", 400),
    (1, TSE_B, 10, 101, "PXS", 3),
    (1, TSE_B, 10, 102, "PT", 130),
    (1, TSE_B, 10, 102, "PL", 380),
    (1, TSE_B, 10, 102, "PXS", 2),
    (1, TSE_A, 1, 9, "PT", 12),
    (1, TSE_A, 1, 9, "PL", 8),
    (3, TSE_A, 1, 1, "PT", 300),
    (3, TSE_A, 1, 1, "PL", 260),
    (3, TSE_A, 1, 1, "PXS", 15),
    (3, TSE_A, 1, 2, "PT", 280),
    (3, TSE_A, 1, 2, "PL", 300),
    (3, TSE_A, 1, 2, "PXS", 10),
    (3, TSE_A, 1, 3, "PT", 200),
    (3, TSE_A, 1, 3, "PL", 330),
    (3, TSE_A, 1, 3, "PXS", 6),
    (3, TSE_A, 1, 4, "PT", 180),
    (3, TSE_A, 1, 4, "PL", 350),
    (3, TSE_A, 1, 4, "PXS", 4),
    (3, TSE_B, 10, 101, "PT", 140),
    (3, TSE_B, 10, 101, "PL", 390),
    (3, TSE_B, 10, 101, "PXS", 0),
    (3, TSE_B, 10, 102, "PT", 120),
    (3, TSE_B, 10, 102, "PL", 370),
    (3, TSE_B, 10, 102, "PXS", 0),
)

DISCARDED = (
    (1, TSE_A, 1, 1, "PT", 999999, 1, STATE, "", ""),
    (1, TSE_A, 1, 1, "", 888888, 2, STATE, "95", "BRANCO"),
    (1, TSE_A, 1, 1, "-1", 777777, 2, STATE, "96", "NULO"),
    (1, "81019", 1, 1, "PL", 666666, 2, "SC", "", ""),
    (6, TSE_A, 1, 1, "PT", 555555, 2, STATE, "", ""),
)

SECTION_COLUMNS = (
    "DT_GERACAO",
    "HH_GERACAO",
    "ANO_ELEICAO",
    "CD_TIPO_ELEICAO",
    "NM_TIPO_ELEICAO",
    "NR_TURNO",
    "CD_ELEICAO",
    "DS_ELEICAO",
    "DT_ELEICAO",
    "TP_ABRANGENCIA",
    "SG_UF",
    "SG_UE",
    "NM_UE",
    "CD_MUNICIPIO",
    "NM_MUNICIPIO",
    "NR_ZONA",
    "NR_SECAO",
    "CD_CARGO",
    "DS_CARGO",
    "NR_VOTAVEL",
    "NM_VOTAVEL",
    "QT_VOTOS",
    "NR_PARTIDO",
    "SG_PARTIDO",
    "NM_PARTIDO",
    "SQ_CANDIDATO",
)

PLACE_COLUMNS = (
    "DT_GERACAO",
    "HH_GERACAO",
    "AA_ELEICAO",
    "DT_ELEICAO",
    "DS_ELEICAO",
    "SG_UF",
    "CD_MUNICIPIO",
    "NM_MUNICIPIO",
    "NR_ZONA",
    "NR_SECAO",
    "NR_LOCAL_VOTACAO",
    "NM_LOCAL_VOTACAO",
    "DS_ENDERECO",
    "NR_CEP",
    "NR_TELEFONE_LOCAL",
)

FOREIGN_PLACE = ("SC", "81019", "Municipio Sintetico de Outra UF", 5, 500, 9001)


def parse_args() -> argparse.Namespace:
    project_root = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(
        description="Gera o fixture sintético de votação por seção e de locais de votação.",
    )
    parser.add_argument(
        "--electorate-file",
        type=Path,
        default=project_root / "src" / "data" / "electorate.json",
        help="JSON oficial do eleitorado, usado só para copiar os códigos TSE/IBGE.",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=project_root / "scripts" / "tests" / "fixtures" / "polling",
        help="Diretório onde os arquivos sintéticos serão gravados.",
    )
    parser.add_argument(
        "--check",
        type=Path,
        help="Em vez de gerar, confere a saída do processamento neste diretório.",
    )
    return parser.parse_args()


def load_municipalities(path: Path) -> dict[str, dict[str, str]]:
    if not path.is_file():
        raise FileNotFoundError(f"JSON do eleitorado não encontrado: {path}")
    payload = json.loads(path.read_text(encoding="utf-8"))
    by_tse_code = {
        str(record["tseCode"]).zfill(5): {
            "ibgeCode": str(ibge_code),
            "tseCode": str(record["tseCode"]).zfill(5),
            "name": str(record["name"]),
        }
        for ibge_code, record in payload["municipalities"].items()
    }
    selected: dict[str, dict[str, str]] = {}
    for tse_code in MUNICIPALITIES:
        record = by_tse_code.get(tse_code)
        if not record:
            raise RuntimeError(f"Código TSE {tse_code} não existe na base municipal.")
        selected[tse_code] = record
    return selected


def write_csv(columns: tuple[str, ...], rows: list[dict[str, str]]) -> bytes:
    buffer = io.StringIO(newline="")
    writer = csv.DictWriter(
        buffer,
        fieldnames=list(columns),
        delimiter=";",
        quotechar='"',
        quoting=csv.QUOTE_ALL,
        lineterminator="\r\n",
    )
    writer.writeheader()
    writer.writerows(rows)
    return buffer.getvalue().encode(SOURCE_ENCODING)


class SectionEntry(NamedTuple):
    office_code: int
    tse_code: str
    zone: int
    section: int
    candidacy: str
    votes: int
    election_type: int
    uf: str
    ballot_number: str
    ballot_name: str


def build_section_row(
    entry: SectionEntry, municipalities: dict[str, dict[str, str]]
) -> dict[str, str]:
    (
        office_code, tse_code, zone, section, candidacy, votes,
        election_type, uf, ballot_number, ballot_name,
    ) = entry
    candidate = CANDIDATES.get((office_code, candidacy))
    party_code = candidacy.rstrip("2") if candidate else ""
    party_number, party_name = PARTIES.get(party_code, ("", ""))
    municipality = municipalities.get(tse_code)
    return {
        "DT_GERACAO": GENERATION_DATE,
        "HH_GERACAO": "03:00:00",
        "ANO_ELEICAO": str(YEAR),
        "CD_TIPO_ELEICAO": str(election_type),
        "NM_TIPO_ELEICAO": (
            "Eleição Ordinária" if election_type == 2 else "Eleição Suplementar"
        ),
        "NR_TURNO": "1",
        "CD_ELEICAO": ELECTION_CODE,
        "DS_ELEICAO": f"Eleições Gerais {YEAR} (fixture sintético)",
        "DT_ELEICAO": ELECTION_DATE,
        "TP_ABRANGENCIA": "F" if office_code == 1 else "E",
        "SG_UF": uf,
        "SG_UE": "BR" if office_code == 1 else uf,
        "NM_UE": "Brasil" if office_code == 1 else uf,
        "CD_MUNICIPIO": tse_code,
        "NM_MUNICIPIO": municipality["name"] if municipality else "Municipio Sintetico",
        "NR_ZONA": str(zone),
        "NR_SECAO": str(section),
        "CD_CARGO": str(office_code),
        "DS_CARGO": OFFICES.get(office_code, "Deputado Federal"),
        "NR_VOTAVEL": candidate[1] if candidate else ballot_number,
        "NM_VOTAVEL": candidate[2] if candidate else ballot_name,
        "QT_VOTOS": str(votes),
        "NR_PARTIDO": party_number,
        "SG_PARTIDO": party_code if candidate else "#NULO#",
        "NM_PARTIDO": party_name if candidate else "#NULO#",
        "SQ_CANDIDATO": candidate[0] if candidate else candidacy,
    }


def build_section_csv(office_code: int, municipalities: dict[str, dict[str, str]]) -> bytes:
    entries = [
        (*entry, 2, STATE, "", "")
        for entry in VOTES
        if entry[0] == office_code
    ] + [entry for entry in DISCARDED if entry[0] in (office_code, 6)]
    rows = [
        build_section_row(SectionEntry(*entry), municipalities=municipalities)
        for entry in entries
    ]
    return write_csv(SECTION_COLUMNS, rows)


def build_places_csv(municipalities: dict[str, dict[str, str]], legacy: bool) -> bytes:
    neighborhood_column = "DS_BAIRRO" if legacy else "NM_BAIRRO"
    columns = (*PLACE_COLUMNS, neighborhood_column)
    if not legacy:
        columns = (*columns, "NR_LATITUDE", "NR_LONGITUDE", "QT_ELEITOR")

    rows: list[dict[str, str]] = []
    for tse_code, zone, section, local_code, electorate in SECTIONS:
        name, address, neighborhood, cep, latitude, longitude = PLACES[
            (tse_code, zone, local_code)
        ]
        latitude, longitude = DIVERGENT_COORDINATES.get(
            (tse_code, zone, section), (latitude, longitude)
        )
        row = {
            "DT_GERACAO": GENERATION_DATE,
            "HH_GERACAO": "03:00:00",
            "AA_ELEICAO": str(YEAR),
            "DT_ELEICAO": ELECTION_DATE,
            "DS_ELEICAO": f"Eleitorado por local de votação {YEAR} (fixture sintético)",
            "SG_UF": STATE,
            "CD_MUNICIPIO": tse_code,
            "NM_MUNICIPIO": municipalities[tse_code]["name"],
            "NR_ZONA": str(zone),
            "NR_SECAO": str(section),
            "NR_LOCAL_VOTACAO": str(local_code),
            "NM_LOCAL_VOTACAO": name,
            "DS_ENDERECO": address,
            "NR_CEP": cep,
            "NR_TELEFONE_LOCAL": "#NULO#",
            neighborhood_column: neighborhood,
        }
        if not legacy:
            row |= {
                "NR_LATITUDE": latitude,
                "NR_LONGITUDE": longitude,
                "QT_ELEITOR": str(electorate),
            }
        rows.append(row)

    uf, tse_code, name, zone, section, local_code = FOREIGN_PLACE
    foreign = dict.fromkeys(columns, "#NULO#") | {
        "DT_GERACAO": GENERATION_DATE,
        "HH_GERACAO": "03:00:00",
        "AA_ELEICAO": str(YEAR),
        "DT_ELEICAO": ELECTION_DATE,
        "DS_ELEICAO": f"Eleitorado por local de votação {YEAR} (fixture sintético)",
        "SG_UF": uf,
        "CD_MUNICIPIO": tse_code,
        "NM_MUNICIPIO": name,
        "NR_ZONA": str(zone),
        "NR_SECAO": str(section),
        "NR_LOCAL_VOTACAO": str(local_code),
        "NM_LOCAL_VOTACAO": "ESCOLA SINTETICA DE OUTRA UF",
        "DS_ENDERECO": "RUA SINTETICA, 1",
        "NR_CEP": "88000000",
        neighborhood_column: "CENTRO",
    }
    if not legacy:
        foreign |= {"NR_LATITUDE": "-27.10000", "NR_LONGITUDE": "-48.60000", "QT_ELEITOR": "500"}
    rows.append(foreign)
    return write_csv(columns, rows)


def write_zip(path: Path, member: str, content: bytes) -> None:
    with ZipFile(path, "w", compression=ZIP_DEFLATED) as archive:
        archive.writestr(member, content)
        archive.writestr(
            "leiame.txt",
            "Fixture sintético do Acquário Mapa. Não são dados oficiais do TSE.\n".encode(
                SOURCE_ENCODING
            ),
        )


def build_electorate_fixture(municipalities: dict[str, dict[str, str]]) -> dict[str, Any]:
    return {
        "metadata": {
            "mode": "synthetic-fixture",
            "state": STATE,
            "municipalityCount": len(municipalities),
            "warning": "Recorte sintético apenas para testes; não substitui electorate.json.",
        },
        "municipalities": {
            record["ibgeCode"]: record
            for record in sorted(municipalities.values(), key=lambda item: item["ibgeCode"])
        },
    }


def place_id(tse_code: str, zone: int, local_code: int) -> str:
    return f"{tse_code}-{zone}-{local_code}"


def expected_votes() -> dict[str, dict[str, dict[str, int]]]:
    section_place = {
        (tse, zone, section): place_id(tse, zone, local)
        for tse, zone, section, local, _ in SECTIONS
    }
    result: dict[str, dict[str, dict[str, int]]] = {}
    for office in OFFICES:
        totals: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
        for row_office, tse, zone, section, candidacy, votes in VOTES:
            place = section_place.get((tse, zone, section))
            if row_office != office or place is None:
                continue
            totals[place][candidacy.rstrip("2")] += votes
        result[f"{YEAR}-{office}-1"] = {
            place: {party: total for party, total in parties.items() if total > 0}
            for place, parties in totals.items()
        }
    return result


def expected_orphan_votes(office: int) -> int:
    orphan_tse, orphan_zone, orphan_section = ORPHAN_SECTION
    return sum(
        votes
        for row_office, tse, zone, section, _, votes in VOTES
        if row_office == office
        and (tse, zone, section) == (orphan_tse, orphan_zone, orphan_section)
    )


def _conferir_locais(places_payload: dict[str, Any]) -> list[str]:
    failures: list[str] = []
    places = {place["id"]: place for place in places_payload["places"]}

    expected_places = {place_id(tse, zone, local) for tse, zone, local in PLACES}
    if set(places) != expected_places:
        failures.append(f"locais: {sorted(places)} != {sorted(expected_places)}")

    electorate: dict[str, int] = defaultdict(int)
    for tse, zone, _, local, voters in SECTIONS:
        electorate[place_id(tse, zone, local)] += voters
    for key, expected in electorate.items():
        actual = places.get(key, {}).get("electorate")
        if actual != expected:
            failures.append(f"eleitorado de {key}: {actual} != {expected}")

    for key, (_, _, neighborhood, _, latitude, _) in PLACES.items():
        place = places.get(place_id(*key), {})
        if latitude == "-1" and place.get("latitude") is not None:
            failures.append(f"{place_id(*key)}: sentinela -1 deveria virar coordenada nula")
        if neighborhood == "#NULO#" and place.get("neighborhood"):
            failures.append(f"{place_id(*key)}: bairro #NULO# deveria virar vazio")

    metadata = places_payload["metadata"]
    sem_coordenada = sum(1 for *_, latitude, _ in PLACES.values() if latitude == "-1")
    sem_bairro = sum(1 for _, _, bairro, *_ in PLACES.values() if bairro == "#NULO#")
    if metadata.get("placesWithoutCoordinates") != sem_coordenada:
        failures.append(
            f"placesWithoutCoordinates {metadata.get('placesWithoutCoordinates')} != "
            f"{sem_coordenada}"
        )
    if metadata.get("placesWithoutNeighborhood") != sem_bairro:
        failures.append(
            f"placesWithoutNeighborhood {metadata.get('placesWithoutNeighborhood')} != {sem_bairro}"
        )
    return failures


def _conferir_votos(out_dir: Path) -> list[str]:
    failures: list[str] = []
    for contest_id, expected in expected_votes().items():
        path = out_dir / f"votes-{contest_id}.json"
        if not path.is_file():
            failures.append(f"faltou {path.name}")
            continue
        payload = json.loads(path.read_text(encoding="utf-8"))
        if payload["votes"] != expected:
            failures.append(f"{contest_id}: {payload['votes']} != {expected}")
        matched = sum(sum(parties.values()) for parties in expected.values())
        if payload["metadata"]["totalVotes"] != matched:
            failures.append(
                f"{contest_id}: totalVotes {payload['metadata']['totalVotes']} != {matched}"
            )
        office = int(contest_id.split("-")[1])
        orphan = expected_orphan_votes(office)
        if payload["metadata"].get("unmatchedVotes", 0) != orphan:
            failures.append(
                f"{contest_id}: unmatchedVotes {payload['metadata'].get('unmatchedVotes')} != "
                f"{orphan}"
            )
    return failures


def check(out_dir: Path) -> int:
    places_files = sorted(out_dir.glob("places*.json"))
    if len(places_files) != 1:
        print(f"FALHOU: esperava um places*.json em {out_dir}, achou {places_files}")
        return 1
    places_payload = json.loads(places_files[0].read_text(encoding="utf-8"))
    failures = _conferir_locais(places_payload) + _conferir_votos(out_dir)

    if failures:
        print("FALHOU:")
        for failure in failures:
            print(f"  - {failure}")
        return 1
    print("Fixture de seções: locais, eleitorado, votos e órfãos conferem.")
    return 0


def main() -> None:
    args = parse_args()
    if args.check:
        sys.exit(check(args.check.resolve()))
    municipalities = load_municipalities(args.electorate_file.resolve())
    output_dir = args.output_dir.resolve()
    output_dir.mkdir(parents=True, exist_ok=True)

    created: list[Path] = []
    for scope, office_code in ((STATE, 3), ("BR", 1)):
        zip_path = output_dir / f"votacao_secao_{YEAR}_{scope}.zip"
        write_zip(
            zip_path,
            f"votacao_secao_{YEAR}_{scope}.csv",
            build_section_csv(office_code, municipalities),
        )
        created.append(zip_path)

    places_variants = (
        (False, "eleitorado_local_votacao"),
        (True, "eleitorado_local_votacao_legado"),
    )
    for legacy, name in places_variants:
        zip_path = output_dir / f"{name}.zip"
        write_zip(zip_path, f"{name}.csv", build_places_csv(municipalities, legacy))
        created.append(zip_path)

    electorate_path = output_dir / "electorate-fixture.json"
    electorate_path.write_text(
        json.dumps(build_electorate_fixture(municipalities), ensure_ascii=False, indent=2)
        + "\n",
        encoding="utf-8",
    )
    created.append(electorate_path)

    print("Fixture SINTÉTICO gerado (não são dados oficiais do TSE):")
    for path in created:
        print(f"  {path}")
    print(
        f"Municípios: {len(municipalities)} · locais: {len(PLACES)} · "
        f"seções: {len(SECTIONS)} · siglas: {len(PARTIES)} · pleitos: {len(OFFICES)} · "
        f"linhas de voto: {len(VOTES)} · linhas descartáveis: {len(DISCARDED)}"
    )


if __name__ == "__main__":
    main()
