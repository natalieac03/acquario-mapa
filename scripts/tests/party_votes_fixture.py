#!/usr/bin/env python3
"""Fixture SINTÉTICO no formato dos ZIPs de votação por partido do TSE (process_tse_municipal.py).

Números inventados, no formato do TSE (CSV ISO-8859-1, ";", campos entre aspas); os códigos
TSE/IBGE dos dois municípios vêm de src/data/electorate.json. Cobre de propósito: colunas de voto
com nomes diferentes por ano (2020 sem o sufixo _VALIDOS, 2024 com); Prefeito (11) e Vereador
(13) em dois turnos; várias zonas no mesmo município, que somam; linhas de eleição suplementar
(CD_TIPO_ELEICAO=1) e de outra UF, com votos absurdos, que têm de ser descartadas e contadas;
par partido/município com zero votos, omitido; sigla fictícia fora do party-spectrum.json, que
dispara o alerta; cobertura municipal parcial em Prefeito, aceita.
VOTES: (ano, turno, cargo, código TSE, zona, sigla, nominais, legenda). expected_contests soma
zonas e nominais + legenda, ignora as descartáveis e omite o zero.

Uso: rode este script, depois process_tse_municipal.py com --input-dir e --electorate-file em
scripts/tests/fixtures/party-votes e --expected-municipalities 2, e por fim este com --check.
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
GENERATION_DATE = "01/01/2026"
ELECTION_DATES = {(2020, 1): "15/11/2020", (2024, 1): "06/10/2024", (2024, 2): "27/10/2024"}
ELECTION_CODES = {2020: "426", 2024: "619"}
OFFICES = {11: "Prefeito", 13: "Vereador"}

MUNICIPALITIES = (TSE_A, TSE_B)
PARTIES = {
    "PT": ("13", "Partido dos Trabalhadores"),
    "PL": ("22", "Partido Liberal"),
    "PXS": ("99", "Partido Sintetico de Teste"),
}

COLUMNS = (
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
    "CD_CARGO",
    "DS_CARGO",
    "TP_AGREMIACAO",
    "NR_PARTIDO",
    "SG_PARTIDO",
    "NM_PARTIDO",
    "ST_VOTO_EM_TRANSITO",
)

VOTES = (
    (2020, 1, 13, TSE_A, 1, "PT", 1200, 100),
    (2020, 1, 13, TSE_A, 1, "PL", 900, 80),
    (2020, 1, 13, TSE_A, 1, "PXS", 50, 5),
    (2020, 1, 13, TSE_A, 2, "PT", 800, 60),
    (2020, 1, 13, TSE_A, 2, "PL", 1100, 70),
    (2020, 1, 13, TSE_A, 2, "PXS", 30, 0),
    (2020, 1, 13, TSE_B, 10, "PT", 400, 20),
    (2020, 1, 13, TSE_B, 10, "PL", 700, 30),
    (2020, 1, 13, TSE_B, 10, "PXS", 0, 0),
    (2020, 1, 11, TSE_A, 1, "PT", 1500, 0),
    (2020, 1, 11, TSE_A, 1, "PL", 1400, 0),
    (2020, 1, 11, TSE_A, 2, "PT", 900, 0),
    (2020, 1, 11, TSE_A, 2, "PL", 1000, 0),
    (2020, 1, 11, TSE_B, 10, "PT", 600, 0),
    (2020, 1, 11, TSE_B, 10, "PL", 800, 0),
    (2024, 1, 13, TSE_A, 1, "PT", 1000, 90),
    (2024, 1, 13, TSE_A, 1, "PL", 1300, 120),
    (2024, 1, 13, TSE_A, 1, "PXS", 40, 10),
    (2024, 1, 13, TSE_A, 2, "PT", 700, 50),
    (2024, 1, 13, TSE_A, 2, "PL", 1200, 110),
    (2024, 1, 13, TSE_B, 10, "PT", 300, 10),
    (2024, 1, 13, TSE_B, 10, "PL", 900, 60),
    (2024, 1, 13, TSE_B, 10, "PXS", 20, 0),
    (2024, 1, 11, TSE_A, 1, "PT", 1800, 0),
    (2024, 1, 11, TSE_A, 1, "PL", 1700, 0),
    (2024, 1, 11, TSE_A, 2, "PT", 1100, 0),
    (2024, 1, 11, TSE_A, 2, "PL", 1200, 0),
    (2024, 2, 11, TSE_A, 1, "PT", 2000, 0),
    (2024, 2, 11, TSE_A, 1, "PL", 2100, 0),
    (2024, 2, 11, TSE_A, 2, "PT", 1300, 0),
    (2024, 2, 11, TSE_A, 2, "PL", 1400, 0),
)

DISCARDED = (
    (2020, 1, 13, TSE_A, 1, "PT", 999999, 999999, 1, STATE),
    (2024, 1, 13, TSE_A, 1, "PL", 888888, 888888, 1, STATE),
    (2024, 1, 13, TSE_A, 1, "PT", 777777, 777777, 2, "SC"),
)


def parse_args() -> argparse.Namespace:
    project_root = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(
        description="Gera o fixture sintético de votação por partido do TSE.",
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
        default=project_root / "scripts" / "tests" / "fixtures" / "party-votes",
        help="Diretório onde os ZIPs sintéticos serão gravados.",
    )
    parser.add_argument(
        "--check",
        type=Path,
        help="Em vez de gerar, confere o JSON produzido pelo processamento.",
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


class PartyRowKey(NamedTuple):
    year: int
    round_number: int
    office_code: int
    tse_code: int | str
    zone: int
    party_code: str
    election_type: int
    uf: str


def build_row(key: PartyRowKey, municipality_name: str) -> dict[str, str]:
    year, round_number, office_code, tse_code, zone, party_code, election_type, uf = key
    party_number, party_name = PARTIES[party_code]
    return {
        "DT_GERACAO": GENERATION_DATE,
        "HH_GERACAO": "03:00:00",
        "ANO_ELEICAO": str(year),
        "CD_TIPO_ELEICAO": str(election_type),
        "NM_TIPO_ELEICAO": (
            "Eleição Ordinária" if election_type == 2 else "Eleição Suplementar"
        ),
        "NR_TURNO": str(round_number),
        "CD_ELEICAO": ELECTION_CODES[year],
        "DS_ELEICAO": f"Eleições Municipais {year} (fixture sintético)",
        "DT_ELEICAO": ELECTION_DATES[(year, round_number)],
        "TP_ABRANGENCIA": "M",
        "SG_UF": uf,
        "SG_UE": str(tse_code),
        "NM_UE": municipality_name,
        "CD_MUNICIPIO": str(tse_code),
        "NM_MUNICIPIO": municipality_name,
        "NR_ZONA": str(zone),
        "CD_CARGO": str(office_code),
        "DS_CARGO": OFFICES[office_code],
        "TP_AGREMIACAO": "Partido isolado",
        "NR_PARTIDO": party_number,
        "SG_PARTIDO": party_code,
        "NM_PARTIDO": party_name,
        "ST_VOTO_EM_TRANSITO": "N",
    }


def build_csv(year: int, municipalities: dict[str, dict[str, str]]) -> bytes:
    nominal_column = "QT_VOTOS_NOMINAIS" if year == 2020 else "QT_VOTOS_NOMINAIS_VALIDOS"
    party_column = "QT_VOTOS_LEGENDA" if year == 2020 else "QT_VOTOS_LEGENDA_VALIDOS"
    columns = [*COLUMNS, nominal_column, party_column]

    buffer = io.StringIO(newline="")
    writer = csv.DictWriter(
        buffer,
        fieldnames=columns,
        delimiter=";",
        quotechar='"',
        quoting=csv.QUOTE_ALL,
        lineterminator="\r\n",
    )
    writer.writeheader()

    entries = [
        (*entry, 2, STATE)
        for entry in VOTES
        if entry[0] == year
    ] + [entry for entry in DISCARDED if entry[0] == year]
    for (
        row_year,
        round_number,
        office_code,
        tse_code,
        zone,
        party_code,
        nominal_votes,
        party_votes,
        election_type,
        uf,
    ) in entries:
        row = build_row(
            PartyRowKey(
                row_year, round_number, office_code, tse_code, zone, party_code,
                election_type, uf,
            ),
            municipalities[tse_code]["name"],
        )
        row[nominal_column] = str(nominal_votes)
        row[party_column] = str(party_votes)
        writer.writerow(row)

    return buffer.getvalue().encode(SOURCE_ENCODING)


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


def expected_contests(ibge_by_tse: dict[str, str]) -> dict[str, dict[str, dict[str, int]]]:
    totals: dict[str, dict[str, dict[str, int]]] = defaultdict(
        lambda: defaultdict(lambda: defaultdict(int))
    )
    for year, round_number, office, tse, _, party, nominal, legend in VOTES:
        totals[f"{year}-{office}-{round_number}"][ibge_by_tse[tse]][party] += nominal + legend
    return {
        contest: {
            ibge: {party: votes for party, votes in parties.items() if votes > 0}
            for ibge, parties in by_municipality.items()
        }
        for contest, by_municipality in totals.items()
    }


def check(output: Path) -> int:
    payload = json.loads(output.read_text(encoding="utf-8"))
    electorate = json.loads(
        (output.parent / "electorate-fixture.json").read_text(encoding="utf-8")
    )
    ibge_by_tse = {
        str(record["tseCode"]).zfill(5): str(ibge)
        for ibge, record in electorate["municipalities"].items()
    }
    expected = expected_contests(ibge_by_tse)
    contests = {contest["id"]: contest for contest in payload["contests"]}
    failures: list[str] = []

    if set(contests) != set(expected):
        failures.append(f"pleitos: {sorted(contests)} != {sorted(expected)}")
    for contest_id, by_municipality in expected.items():
        contest = contests.get(contest_id)
        if contest is None:
            continue
        actual = {
            ibge: record["votes"] for ibge, record in contest["municipalities"].items()
        }
        if actual != by_municipality:
            failures.append(f"{contest_id}: {actual} != {by_municipality}")
        total = sum(sum(parties.values()) for parties in by_municipality.values())
        if contest["stateTotalVotes"] != total:
            failures.append(
                f"{contest_id}: stateTotalVotes {contest['stateTotalVotes']} != {total}"
            )

    discarded = payload["metadata"].get("discardedRows", {})
    if sum(discarded.values()) != len(DISCARDED):
        failures.append(f"linhas descartadas: {discarded} != {len(DISCARDED)}")

    if failures:
        print("FALHOU:")
        for failure in failures:
            print(f"  - {failure}")
        return 1
    print("Fixture de votação por partido: pleitos, municípios e totais conferem.")
    return 0


def main() -> None:
    args = parse_args()
    if args.check:
        sys.exit(check(args.check.resolve()))
    municipalities = load_municipalities(args.electorate_file.resolve())
    output_dir = args.output_dir.resolve()
    output_dir.mkdir(parents=True, exist_ok=True)

    created: list[Path] = []
    for year in (2020, 2024):
        zip_path = output_dir / f"votacao_partido_munzona_{year}_{STATE}.zip"
        write_zip(
            zip_path,
            f"votacao_partido_munzona_{year}_{STATE}.csv",
            build_csv(year, municipalities),
        )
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
        f"Municípios: {len(municipalities)} · partidos: {len(PARTIES)} · "
        f"cargos: {len(OFFICES)} · linhas de voto: {len(VOTES)} · "
        f"linhas descartáveis: {len(DISCARDED)}"
    )


if __name__ == "__main__":
    main()
