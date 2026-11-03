"""Sincroniza a tabela de municípios a partir do JSON TSE/IBGE validado.

Atribuir `name` grava também `name_search` (o @validates do modelo), então a busca sem
acento acompanha cada sincronização.
"""

from __future__ import annotations

import argparse

from app import estado

from ..database import SessionLocal
from ..models import Municipality
from .comum import (
    ANO_DO_ELEITORADO_SEM_SNAPSHOT,
    anos_eleitorais_dos_snapshots,
    checksum_de,
    execucao_de_importacao,
    ler_json,
)


def _ano_do_eleitorado_valido(ano: int) -> bool:
    anos = anos_eleitorais_dos_snapshots()
    if anos is None:
        return ano == ANO_DO_ELEITORADO_SEM_SNAPSHOT
    return ano > max(anos)


def _regra_do_ano() -> str:
    anos = anos_eleitorais_dos_snapshots()
    if anos is None:
        return str(ANO_DO_ELEITORADO_SEM_SNAPSHOT)
    return f"eleitorado posterior a {max(anos)}"


def _ler_cabecalho(payload: object) -> tuple[dict, dict]:
    if not isinstance(payload, dict):
        raise SystemExit("O arquivo precisa conter um objeto JSON.")
    metadata = payload.get("metadata")
    if not isinstance(metadata, dict):
        raise SystemExit("Metadados eleitorais ausentes ou inválidos.")
    ano = int(metadata.get("year", -1))
    if (
        metadata.get("state") != estado.UF
        or not _ano_do_eleitorado_valido(ano)
        or int(metadata.get("municipalityCount", -1)) != estado.MUNICIPIOS
    ):
        raise SystemExit(
            f"Os metadados não correspondem ao recorte {estado.UF}/{_regra_do_ano()} "
            f"com {estado.MUNICIPIOS} municípios."
        )
    records = payload.get("municipalities")
    if not isinstance(records, dict) or len(records) != estado.MUNICIPIOS:
        raise SystemExit(
            f"O JSON precisa conter exatamente os {estado.MUNICIPIOS} municípios validados."
        )
    return metadata, records


def _validar_registros(records: dict) -> list[dict[str, object]]:
    normalized_records: list[dict[str, object]] = []
    tse_codes: set[str] = set()
    municipality_names: set[str] = set()
    for key, raw in records.items():
        if not isinstance(raw, dict):
            raise SystemExit("Há um registro municipal inválido no JSON.")
        ibge_code = str(raw.get("ibgeCode", ""))
        tse_code = str(raw.get("tseCode", ""))
        if key != ibge_code or len(ibge_code) != 7 or not ibge_code.isdigit():
            raise SystemExit(f"Código IBGE inválido ou divergente: {key}.")
        if not tse_code or tse_code in tse_codes:
            raise SystemExit(f"Código TSE ausente ou duplicado em {ibge_code}.")
        tse_codes.add(tse_code)
        try:
            electorate = int(raw["electorate"])
            state_rank = int(raw["stateRank"])
        except (KeyError, TypeError, ValueError) as error:
            raise SystemExit(f"Indicadores inválidos em {ibge_code}.") from error
        if electorate < 0 or not 1 <= state_rank <= estado.MUNICIPIOS:
            raise SystemExit(f"Indicadores fora do intervalo em {ibge_code}.")
        name = str(raw.get("name", "")).strip()
        normalized_name = name.casefold()
        if not name:
            raise SystemExit(f"Município sem nome em {ibge_code}.")
        if normalized_name in municipality_names:
            raise SystemExit(f"Nome municipal duplicado: {name}.")
        municipality_names.add(normalized_name)
        normalized_records.append(raw)
    return normalized_records


def seed_municipalities(args: argparse.Namespace) -> None:
    source_bytes, payload = ler_json(args.file)
    metadata, records = _ler_cabecalho(payload)
    normalized_records = _validar_registros(records)

    expected_total = int(metadata.get("stateElectorate", -1))
    actual_total = sum(int(raw["electorate"]) for raw in normalized_records)
    if expected_total != actual_total:
        raise SystemExit(
            f"O total estadual diverge: metadado {expected_total}, soma {actual_total}."
        )

    checksum = checksum_de(source_bytes)
    with (
        SessionLocal() as db,
        execucao_de_importacao(db, "tse_electorate_2026", checksum) as import_run,
    ):
        for raw in normalized_records:
            ibge_code = str(raw["ibgeCode"])
            municipality = db.get(Municipality, ibge_code)
            if not municipality:
                municipality = Municipality(ibge_code=ibge_code)
                db.add(municipality)
            municipality.tse_code = str(raw["tseCode"])
            municipality.name = str(raw["name"])
            municipality.uf = estado.UF
            municipality.electorate_2026 = int(raw["electorate"])
            municipality.state_rank = int(raw["stateRank"])
        import_run.row_count = len(normalized_records)
    print(f"Municípios sincronizados: {estado.MUNICIPIOS}/{estado.MUNICIPIOS}.")
