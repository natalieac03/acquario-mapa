#!/usr/bin/env python3
"""Processa o perfil do eleitorado do TSE para o mapa municipal do estado.

O script lê diretamente os ZIPs oficiais do TSE, sem extrair os CSVs gigantes,
relaciona os códigos municipais TSE/IBGE e gera um JSON pequeno para o React.
Usa apenas a biblioteca padrão do Python.

- Os módulos irmãos (estado, tse_io) vêm do diretório deste script, qualquer
  que seja o diretório de trabalho de quem chama.
- UF e número de municípios vêm de scripts/estado.py (fonte única, com teste
  de concordância contra o frontend); os apelidos STATE e
  EXPECTED_MUNICIPALITIES são só os nomes locais dessas constantes.
- O ano sai do próprio pacote (perfil_eleitorado_<ano>_<uf>.csv e, se houver,
  a coluna ANO_ELEICAO); --ano só confere, e diferente do pacote recusa rodar.
- Procedencia guarda de onde veio a saída: ano, datas de geração, linhas lidas
  e os dois ZIPs.
"""

from __future__ import annotations

import argparse
import math
import re
import sys
import unicodedata
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from estado import DE_NOME as STATE_NAME_DE  # noqa: E402
from estado import MUNICIPIOS as EXPECTED_MUNICIPALITIES  # noqa: E402
from estado import UF as STATE  # noqa: E402
from tse_io import csv_reader, find_member, parse_int, sha256_file, write_json_atomic  # noqa: E402

PROFILE_REQUIRED_COLUMNS = {
    "DT_GERACAO",
    "SG_UF",
    "CD_MUNICIPIO",
    "NM_MUNICIPIO",
    "NR_ZONA",
    "DS_GENERO",
    "DS_FAIXA_ETARIA",
    "QT_ELEITORES",
    "QT_ELEITORES_BIOMETRIA",
    "QT_ELEITORES_DEFICIENCIA",
    "QT_ELEITORES_NOME_SOCIAL",
}

MAPPING_REQUIRED_COLUMNS = {
    "DT_GERACAO",
    "SG_UF",
    "CD_MUNICIPIO_TSE",
    "NM_MUNICIPIO_TSE",
    "CD_MUNICIPIO_IBGE",
    "NM_MUNICIPIO_IBGE",
}


def parse_args() -> argparse.Namespace:
    project_root = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(
        description=f"Gera os indicadores municipais do eleitorado {STATE_NAME_DE}.",
    )
    parser.add_argument(
        "--profile-zip",
        type=Path,
        required=True,
        help="Caminho para perfil_eleitorado_<ano>.zip.",
    )
    parser.add_argument(
        "--ano",
        type=int,
        default=None,
        help="Ano esperado do perfil; se não bater com o pacote do TSE, o script recusa rodar.",
    )
    parser.add_argument(
        "--mapping-zip",
        type=Path,
        required=True,
        help="Caminho para municipio_tse_ibge.zip.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=project_root / "src" / "data" / "electorate.json",
        help="JSON de saída (padrão: src/data/electorate.json).",
    )
    return parser.parse_args()


def require_file(path: Path, label: str) -> None:
    if not path.is_file():
        raise FileNotFoundError(f"{label} não encontrado: {path}")


def validate_columns(
    fieldnames: Iterable[str] | None,
    required: set[str],
    label: str,
) -> None:
    available = set(fieldnames or [])
    missing = sorted(required - available)
    if missing:
        raise RuntimeError(f"Colunas ausentes em {label}: {', '.join(missing)}")


def normalize_code(value: str | None) -> str:
    return (value or "").strip().zfill(5)


def normalize_label(value: str | None) -> str:
    return " ".join((value or "NÃO INFORMADO").strip().split())


def normalize_municipality_name(value: str | None) -> str:
    words = normalize_label(value).split()
    connectors = {"Da", "Das", "De", "Do", "Dos", "E"}
    return " ".join(
        word.lower() if index > 0 and word in connectors else word
        for index, word in enumerate(words)
    )


def ascii_key(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value)
    return "".join(char for char in normalized if not unicodedata.combining(char)).upper()


def load_mapping(path: Path) -> tuple[dict[str, dict[str, str]], str, int]:
    mapping: dict[str, dict[str, str]] = {}
    generation_dates: set[str] = set()
    row_count = 0

    with ZipFile(path) as archive:
        member = find_member(archive, "municipio_tse_ibge.csv", "CSV de códigos")
        with archive.open(member) as raw:
            reader = csv_reader(raw)
            validate_columns(reader.fieldnames, MAPPING_REQUIRED_COLUMNS, member)

            for linha, row in enumerate(reader, start=2):
                row_count = linha
                if row["SG_UF"].strip().upper() != STATE:
                    continue

                tse_code = normalize_code(row["CD_MUNICIPIO_TSE"])
                ibge_code = row["CD_MUNICIPIO_IBGE"].strip()
                entry = {
                    "tseCode": tse_code,
                    "tseName": normalize_label(row["NM_MUNICIPIO_TSE"]),
                    "ibgeCode": ibge_code,
                    "name": normalize_municipality_name(row["NM_MUNICIPIO_IBGE"]),
                }

                previous = mapping.get(tse_code)
                if previous and previous != entry:
                    raise RuntimeError(
                        f"Código TSE {tse_code} possui correspondências conflitantes: "
                        f"{previous} e {entry}"
                    )

                mapping[tse_code] = entry
                generation_dates.add(row["DT_GERACAO"].strip())

    if len(mapping) != EXPECTED_MUNICIPALITIES:
        raise RuntimeError(
            f"A correspondência possui {len(mapping)} municípios {STATE_NAME_DE}; "
            f"esperados {EXPECTED_MUNICIPALITIES}."
        )
    if len(generation_dates) != 1:
        raise RuntimeError(
            f"Datas de geração inesperadas na correspondência: {generation_dates}"
        )

    return mapping, generation_dates.pop(), row_count


def new_accumulator(name: str) -> dict[str, Any]:
    return {
        "tseName": name,
        "electorate": 0,
        "biometrics": 0,
        "disability": 0,
        "socialName": 0,
        "zones": set(),
        "ageGroups": defaultdict(int),
        "genderGroups": defaultdict(int),
    }


def ano_do_pacote(path: Path) -> tuple[int, str]:
    """(ano, membro): o CSV perfil_eleitorado_<ano>_<uf>.csv do ZIP do TSE."""
    padrao = re.compile(rf"perfil_eleitorado_(\d{{4}})_{STATE.lower()}\.csv$")
    with ZipFile(path) as archive:
        achados = [
            (int(m.group(1)), nome)
            for nome in archive.namelist()
            if (m := padrao.search(nome.lower()))
        ]
    if len(achados) != 1:
        raise RuntimeError(
            f"Esperado exatamente um perfil_eleitorado_<ano>_{STATE.lower()}.csv em "
            f"{path.name}; encontrados: {[nome for _, nome in achados]}"
        )
    return achados[0]


def load_profile(
    path: Path, member: str, ano: int
) -> tuple[dict[str, dict[str, Any]], str, int]:
    totals: dict[str, dict[str, Any]] = {}
    generation_dates: set[str] = set()
    processed_rows = 0

    with ZipFile(path) as archive, archive.open(member) as raw:
        reader = csv_reader(raw)
        validate_columns(reader.fieldnames, PROFILE_REQUIRED_COLUMNS, member)
        tem_coluna_de_ano = "ANO_ELEICAO" in (reader.fieldnames or [])

        for row_number, row in enumerate(reader, start=2):
            if row["SG_UF"].strip().upper() != STATE:
                raise RuntimeError(
                    f"UF inesperada na linha {row_number}: {row['SG_UF']!r}"
                )

            ano_da_linha = (
                parse_int(row["ANO_ELEICAO"], "ANO_ELEICAO", row_number)
                if tem_coluna_de_ano
                else ano
            )
            if ano_da_linha != ano:
                raise RuntimeError(
                    f"ANO_ELEICAO {row['ANO_ELEICAO']!r} na linha {row_number} "
                    f"não bate com o ano do pacote ({ano})."
                )
            processed_rows += 1
            tse_code = normalize_code(row["CD_MUNICIPIO"])
            municipality = totals.setdefault(
                tse_code,
                new_accumulator(normalize_label(row["NM_MUNICIPIO"])),
            )

            electorate = parse_int(row["QT_ELEITORES"], "QT_ELEITORES", row_number)
            municipality["electorate"] += electorate
            municipality["biometrics"] += parse_int(
                row["QT_ELEITORES_BIOMETRIA"],
                "QT_ELEITORES_BIOMETRIA",
                row_number,
            )
            municipality["disability"] += parse_int(
                row["QT_ELEITORES_DEFICIENCIA"],
                "QT_ELEITORES_DEFICIENCIA",
                row_number,
            )
            municipality["socialName"] += parse_int(
                row["QT_ELEITORES_NOME_SOCIAL"],
                "QT_ELEITORES_NOME_SOCIAL",
                row_number,
            )
            municipality["zones"].add(row["NR_ZONA"].strip())
            municipality["ageGroups"][normalize_label(row["DS_FAIXA_ETARIA"])] += electorate
            municipality["genderGroups"][normalize_label(row["DS_GENERO"])] += electorate
            generation_dates.add(row["DT_GERACAO"].strip())

    if len(totals) != EXPECTED_MUNICIPALITIES:
        raise RuntimeError(
            f"O perfil possui {len(totals)} municípios {STATE_NAME_DE}; "
            f"esperados {EXPECTED_MUNICIPALITIES}."
        )
    if len(generation_dates) != 1:
        raise RuntimeError(f"Datas de geração inesperadas no perfil: {generation_dates}")

    return totals, generation_dates.pop(), processed_rows


def quantile_thresholds(values: list[int]) -> list[int]:
    ordered = sorted(values)
    thresholds: list[int] = []
    for quantile in (0.2, 0.4, 0.6, 0.8):
        index = max(0, math.ceil(quantile * len(ordered)) - 1)
        thresholds.append(ordered[index])
    return thresholds


def top_age_group(age_groups: dict[str, int]) -> tuple[str, int]:
    eligible = {
        label: count
        for label, count in age_groups.items()
        if ascii_key(label) not in {"INVALIDO", "NAO INFORMADO"}
    }
    source = eligible or age_groups
    return max(source.items(), key=lambda item: (item[1], item[0]))


@dataclass(frozen=True)
class Procedencia:
    ano: int
    profile_date: str
    mapping_date: str
    processed_rows: int
    profile_path: Path
    mapping_path: Path


def build_output(
    mapping: dict[str, dict[str, str]],
    totals: dict[str, dict[str, Any]],
    procedencia: Procedencia,
) -> dict[str, Any]:
    missing_mapping = sorted(set(totals) - set(mapping))
    missing_profile = sorted(set(mapping) - set(totals))
    if missing_mapping or missing_profile:
        raise RuntimeError(
            "Cobertura TSE/IBGE incompleta. "
            f"Sem correspondência: {missing_mapping}; sem perfil: {missing_profile}"
        )

    state_total = sum(item["electorate"] for item in totals.values())
    if state_total <= 0:
        raise RuntimeError("O total estadual do eleitorado é inválido.")

    ordered_codes = sorted(
        totals,
        key=lambda code: (-totals[code]["electorate"], mapping[code]["name"]),
    )
    ranks: dict[str, int] = {}
    previous_total: int | None = None
    previous_rank = 0
    for position, code in enumerate(ordered_codes, start=1):
        total = totals[code]["electorate"]
        rank = previous_rank if total == previous_total else position
        ranks[code] = rank
        previous_total = total
        previous_rank = rank

    municipalities: dict[str, dict[str, Any]] = {}
    used_ibge_codes: set[str] = set()

    for tse_code, aggregate in totals.items():
        correspondence = mapping[tse_code]
        ibge_code = correspondence["ibgeCode"]
        if ibge_code in used_ibge_codes:
            raise RuntimeError(f"Código IBGE duplicado na saída: {ibge_code}")
        used_ibge_codes.add(ibge_code)

        gender_groups = {
            ascii_key(label): count
            for label, count in aggregate["genderGroups"].items()
        }
        female = gender_groups.get("FEMININO", 0)
        male = gender_groups.get("MASCULINO", 0)
        not_informed = aggregate["electorate"] - female - male
        age_label, age_count = top_age_group(dict(aggregate["ageGroups"]))

        if sum(aggregate["ageGroups"].values()) != aggregate["electorate"]:
            raise RuntimeError(f"Faixas etárias não fecham para {tse_code}.")
        if sum(aggregate["genderGroups"].values()) != aggregate["electorate"]:
            raise RuntimeError(f"Gêneros não fecham para {tse_code}.")
        if not_informed < 0:
            raise RuntimeError(f"Distribuição de gênero inválida para {tse_code}.")

        electorate = aggregate["electorate"]
        for field in ("biometrics", "disability", "socialName"):
            value = aggregate[field]
            if value < 0 or value > electorate:
                raise RuntimeError(
                    f"Contagem {field} inválida para {tse_code}: "
                    f"{value} de {electorate}."
                )

        municipalities[ibge_code] = {
            "ibgeCode": ibge_code,
            "tseCode": tse_code,
            "name": correspondence["name"],
            "electorate": electorate,
            "stateSharePct": round(electorate / state_total * 100, 4),
            "stateRank": ranks[tse_code],
            "zoneCount": len(aggregate["zones"]),
            "biometrics": aggregate["biometrics"],
            "biometricsPct": round(aggregate["biometrics"] / electorate * 100, 2),
            "registeredDisability": aggregate["disability"],
            "socialName": aggregate["socialName"],
            "topAgeGroup": {
                "label": age_label,
                "electorate": age_count,
                "percentage": round(age_count / electorate * 100, 2),
            },
            "gender": {
                "female": female,
                "male": male,
                "notInformed": not_informed,
            },
        }

    return {
        "metadata": {
            "state": STATE,
            "year": procedencia.ano,
            "source": "Tribunal Superior Eleitoral (TSE) — Sistema ELO",
            "dataset": f"Eleitorado - {procedencia.ano}",
            "profileGeneratedAt": procedencia.profile_date,
            "mappingGeneratedAt": procedencia.mapping_date,
            "processedAtUtc": datetime.now(UTC).isoformat(timespec="seconds"),
            "processedRows": procedencia.processed_rows,
            "municipalityCount": len(municipalities),
            "stateElectorate": state_total,
            "electorateThresholds": quantile_thresholds(
                [item["electorate"] for item in municipalities.values()]
            ),
            "inputFiles": {
                "profile": {
                    "name": procedencia.profile_path.name,
                    "sha256": sha256_file(procedencia.profile_path),
                },
                "mapping": {
                    "name": procedencia.mapping_path.name,
                    "sha256": sha256_file(procedencia.mapping_path),
                },
            },
        },
        "municipalities": dict(sorted(municipalities.items())),
    }


def main() -> None:
    args = parse_args()
    require_file(args.profile_zip, "ZIP do perfil eleitoral")
    require_file(args.mapping_zip, "ZIP da correspondência TSE/IBGE")

    ano, membro = ano_do_pacote(args.profile_zip)
    if args.ano is not None and args.ano != ano:
        raise SystemExit(
            f"--ano {args.ano} não bate com o pacote do TSE: {membro} é de {ano}. "
            "Confira o arquivo baixado antes de gerar o eleitorado."
        )
    mapping, mapping_date, mapping_rows = load_mapping(args.mapping_zip)
    totals, profile_date, processed_rows = load_profile(args.profile_zip, membro, ano)
    output = build_output(
        mapping,
        totals,
        Procedencia(
            ano, profile_date, mapping_date, processed_rows, args.profile_zip, args.mapping_zip
        ),
    )

    write_json_atomic(output, args.output, indent=2)

    metadata = output["metadata"]
    top_five = sorted(
        output["municipalities"].values(),
        key=lambda item: item["stateRank"],
    )[:5]
    print(f"Linhas do perfil processadas: {processed_rows:,}")
    print(f"Linhas percorridas na correspondência: {mapping_rows:,}")
    print(f"Municípios relacionados: {metadata['municipalityCount']}")
    print(f"Eleitorado total {STATE_NAME_DE}: {metadata['stateElectorate']:,}")
    print(f"Faixas do mapa: {metadata['electorateThresholds']}")
    print("Cinco maiores eleitorados:")
    for municipality in top_five:
        print(
            f"  {municipality['stateRank']}º {municipality['name']}: "
            f"{municipality['electorate']:,}"
        )
    print(f"JSON gerado em: {args.output}")


if __name__ == "__main__":
    main()
