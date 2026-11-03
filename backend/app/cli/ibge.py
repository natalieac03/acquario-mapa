"""Importa o snapshot socioeconômico municipal do IBGE, preservando anos e lacunas oficiais."""

from __future__ import annotations

import argparse
import math

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app import estado

from ..database import SessionLocal
from ..models import IndicatorDefinition, Municipality, MunicipalityIndicatorValue
from .comum import checksum_de, execucao_de_importacao, ler_json

VALID_FORMATS = {"integer", "decimal", "currency", "percent"}


def _ler_cabecalho(payload: object) -> tuple[dict, dict]:
    if not isinstance(payload, dict):
        raise SystemExit("O arquivo IBGE precisa conter um objeto JSON.")
    metadata = payload.get("metadata")
    records = payload.get("municipalities")
    if not isinstance(metadata, dict) or not isinstance(records, dict):
        raise SystemExit("Metadados ou municípios da base IBGE estão ausentes.")
    if (
        metadata.get("state") != estado.UF
        or int(metadata.get("municipalityCount", -1)) != estado.MUNICIPIOS
        or len(records) != estado.MUNICIPIOS
    ):
        raise SystemExit(
            f"A base IBGE precisa conter exatamente os {estado.MUNICIPIOS} "
            f"municípios {estado.DE_NOME}."
        )
    return metadata, records


def _validar_definicao(raw: object, definitions: dict, ibge_ids: set[int]) -> tuple[str, int]:
    if not isinstance(raw, dict):
        raise SystemExit("Há uma definição de indicador inválida.")
    code = str(raw.get("code", ""))
    try:
        ibge_id = int(raw["ibgeIndicatorId"])
        year = int(raw["referenceYear"])
        coverage = int(raw["coverageCount"])
    except (KeyError, TypeError, ValueError) as error:
        indicator_label = code or "?"
        raise SystemExit(
            f"Metadados numéricos inválidos no indicador {indicator_label}."
        ) from error
    value_format = str(raw.get("valueFormat", ""))
    if (
        not code
        or code in definitions
        or ibge_id in ibge_ids
        or not 1900 <= year <= 2200
        or not 0 <= coverage <= estado.MUNICIPIOS
        or value_format not in VALID_FORMATS
    ):
        raise SystemExit(f"Definição inválida ou duplicada: {code or ibge_id}.")
    for field in ("label", "shortLabel", "description", "unit"):
        if not str(raw.get(field, "")).strip():
            raise SystemExit(f"Campo {field} ausente no indicador {code}.")
    return code, ibge_id


def _ler_definicoes(metadata: dict) -> dict[str, dict[str, object]]:
    raw_definitions = metadata.get("indicators")
    if not isinstance(raw_definitions, list) or not raw_definitions:
        raise SystemExit("O catálogo de indicadores IBGE está ausente.")
    if int(metadata.get("indicatorCount", -1)) != len(raw_definitions):
        raise SystemExit("A quantidade de indicadores diverge dos metadados.")
    definitions: dict[str, dict[str, object]] = {}
    ibge_ids: set[int] = set()
    for raw in raw_definitions:
        code, ibge_id = _validar_definicao(raw, definitions, ibge_ids)
        definitions[code] = raw
        ibge_ids.add(ibge_id)
    return definitions


def _ler_valor(raw_value: object, definition: dict, rotulo: str) -> float:
    if isinstance(raw_value, bool):
        raise SystemExit(f"Valor booleano inválido em {rotulo}.")
    try:
        value = float(raw_value)
    except (TypeError, ValueError) as error:
        raise SystemExit(f"Valor não numérico em {rotulo}.") from error
    if not math.isfinite(value) or value < 0:
        raise SystemExit(f"Valor fora do intervalo em {rotulo}.")
    if definition["valueFormat"] == "percent" and value > 100:
        raise SystemExit(f"Percentual acima de 100 em {rotulo}.")
    return value


def _validar_municipio(key: str, raw_record: object, definitions: dict) -> tuple[str, dict]:
    if not isinstance(raw_record, dict):
        raise SystemExit(f"Registro IBGE inválido: {key}.")
    ibge_code = str(raw_record.get("ibgeCode", ""))
    name = str(raw_record.get("name", "")).strip()
    values = raw_record.get("values")
    if (
        key != ibge_code
        or len(ibge_code) != 7
        or not ibge_code.isdigit()
        or not name
        or not isinstance(values, dict)
        or set(values) != set(definitions)
    ):
        raise SystemExit(f"Município ou conjunto de indicadores inválido: {key}.")
    return ibge_code, values


def _normalizar_valores(records: dict, definitions: dict) -> tuple[list, dict, dict]:
    normalized_values: list[dict[str, object]] = []
    coverage_by_code = {code: 0 for code in definitions}
    missing_by_code = {code: [] for code in definitions}
    for key, raw_record in records.items():
        ibge_code, values = _validar_municipio(key, raw_record, definitions)
        for code, raw_value in values.items():
            definition = definitions[code]
            if raw_value is None:
                missing_by_code[code].append(ibge_code)
                continue
            value = _ler_valor(raw_value, definition, f"{ibge_code}/{code}")
            coverage_by_code[code] += 1
            normalized_values.append(
                {
                    "municipality_ibge_code": ibge_code,
                    "indicator_code": code,
                    "reference_year": int(definition["referenceYear"]),
                    "value": value,
                }
            )
    return normalized_values, coverage_by_code, missing_by_code


def _conferir_cobertura(definitions: dict, coverage_by_code: dict, missing_by_code: dict) -> None:
    for code, definition in definitions.items():
        expected_missing = sorted(
            str(item) for item in definition.get("missingMunicipalityCodes", [])
        )
        if coverage_by_code[code] != int(definition["coverageCount"]):
            raise SystemExit(f"Cobertura divergente no indicador {code}.")
        if sorted(missing_by_code[code]) != expected_missing:
            raise SystemExit(f"Lista de lacunas divergente no indicador {code}.")
        if bool(definition.get("requiredCoverage")) and coverage_by_code[code] != estado.MUNICIPIOS:
            raise SystemExit(
                f"O indicador obrigatório {code} não cobre os {estado.MUNICIPIOS} municípios."
            )


def _conferir_municipios(db: Session, records: dict) -> None:
    municipalities = {item.ibge_code: item for item in db.scalars(select(Municipality))}
    if len(municipalities) != estado.MUNICIPIOS or set(municipalities) != set(records):
        raise SystemExit(
            f"Carregue primeiro os {estado.MUNICIPIOS} municípios com seed-municipalities."
        )
    for code, record in records.items():
        if municipalities[code].name != str(record["name"]):
            raise SystemExit(f"Nome municipal divergente entre TSE e IBGE: {code}.")


def _gravar_definicoes(db: Session, definitions: dict, fonte: tuple[str, str]) -> None:
    source_name, source_url = fonte
    for code, raw in definitions.items():
        definition = db.get(IndicatorDefinition, code)
        if not definition:
            definition = IndicatorDefinition(code=code)
            db.add(definition)
        definition.ibge_indicator_id = int(raw["ibgeIndicatorId"])
        definition.label = str(raw["label"])
        definition.short_label = str(raw["shortLabel"])
        definition.description = str(raw["description"])
        definition.unit = str(raw["unit"])
        definition.value_format = str(raw["valueFormat"])
        definition.source_name = source_name
        definition.source_url = source_url
        db.execute(
            delete(MunicipalityIndicatorValue).where(
                MunicipalityIndicatorValue.indicator_code == code,
                MunicipalityIndicatorValue.reference_year
                == int(raw["referenceYear"]),
            )
        )


def import_ibge_indicators(args: argparse.Namespace) -> None:
    source_bytes, payload = ler_json(args.file)
    metadata, records = _ler_cabecalho(payload)
    definitions = _ler_definicoes(metadata)
    normalized_values, coverage_by_code, missing_by_code = _normalizar_valores(records, definitions)
    _conferir_cobertura(definitions, coverage_by_code, missing_by_code)

    checksum = checksum_de(source_bytes)
    source_name = str(metadata.get("source", "IBGE"))
    source_url = str(metadata.get("sourceUrl", ""))
    if not source_url.startswith("https://"):
        raise SystemExit("A URL oficial da fonte IBGE é inválida.")

    with SessionLocal() as db:
        _conferir_municipios(db, records)
        with execucao_de_importacao(db, "ibge_socioeconomic", checksum) as import_run:
            _gravar_definicoes(db, definitions, (source_name, source_url))
            db.flush()
            db.add_all(
                MunicipalityIndicatorValue(**item) for item in normalized_values
            )
            import_run.row_count = len(normalized_values)

    print(
        f"Indicadores IBGE importados: {len(definitions)} séries, "
        f"{len(normalized_values)} valores municipais."
    )
