"""Importa a demonstração sintética de cadastros geocodificados, validada e minimizada."""

from __future__ import annotations

import argparse
from datetime import date, datetime

from sqlalchemy import delete, select

from app import estado

from ..database import SessionLocal
from ..models import CampaignRegistration, Municipality
from .comum import checksum_de, execucao_de_importacao, ler_json

VALID_SOURCES = {"field", "event", "digital", "referral"}
VALID_STATUSES = {"pending", "contacted", "completed"}


def _ler_cabecalho(payload: object) -> list:
    metadata = payload.get("metadata") if isinstance(payload, dict) else None
    records = payload.get("records") if isinstance(payload, dict) else None
    if (
        not isinstance(metadata, dict)
        or metadata.get("mode") != "synthetic-demo"
        or metadata.get("state") != estado.UF
        or not isinstance(records, list)
        or not records
    ):
        raise SystemExit(
            f"A demonstração precisa ser sintética, não vazia e limitada a {estado.NOME}."
        )
    if int(metadata.get("recordCount", -1)) != len(records):
        raise SystemExit("A contagem de cadastros diverge dos metadados.")
    return records


def _data_iso(valor: object) -> datetime:
    return datetime.fromisoformat(str(valor).replace("Z", "+00:00"))


def _normalizar_cadastro(index: int, raw: object) -> dict[str, object]:
    if not isinstance(raw, dict):
        raise SystemExit(f"Cadastro sintético inválido na linha {index}.")
    municipality_id = str(raw.get("municipalityId", ""))
    cep_prefix = str(raw.get("cepPrefix", ""))
    source_name = str(raw.get("source", ""))
    follow_up_status = str(raw.get("followUpStatus", ""))
    if (
        len(municipality_id) != 7
        or not municipality_id.isdigit()
        or len(cep_prefix) != 5
        or not cep_prefix.isdigit()
        or source_name not in VALID_SOURCES
        or follow_up_status not in VALID_STATUSES
    ):
        raise SystemExit(f"Cadastro sintético inválido na linha {index}.")
    latitude = raw.get("latitude")
    longitude = raw.get("longitude")
    normalizado = {
        "municipality_ibge_code": municipality_id,
        "cep_prefix": cep_prefix,
        "neighborhood": str(raw.get("neighborhood", "")).strip(),
        "latitude": None if latitude is None else round(float(latitude), 3),
        "longitude": None if longitude is None else round(float(longitude), 3),
        "geocode_precision": str(raw.get("geocodePrecision", "municipality")),
        "source": source_name,
        "follow_up_status": follow_up_status,
        "consent_at": _data_iso(raw["consentAt"]),
        "consent_channel": str(raw.get("consentChannel", "demo")),
        "consent_version": str(raw.get("consentVersion", "demo-v1")),
        "retention_until": date.fromisoformat(str(raw["retentionUntil"])),
        "data_origin": "synthetic-demo",
        "created_at": _data_iso(raw["createdAt"]),
    }
    if not normalizado["neighborhood"]:
        raise SystemExit(f"Bairro ausente na linha {index}.")
    return normalizado


def import_campaign_registration_demo(args: argparse.Namespace) -> None:
    source_bytes, payload = ler_json(args.file)
    records = _ler_cabecalho(payload)
    normalized = [_normalizar_cadastro(index, raw) for index, raw in enumerate(records, start=1)]

    checksum = checksum_de(source_bytes)
    with SessionLocal() as db:
        municipality_ids = set(db.scalars(select(Municipality.ibge_code)))
        source_ids = {str(item["municipality_ibge_code"]) for item in normalized}
        missing = sorted(source_ids - municipality_ids)
        if missing:
            raise SystemExit(
                "Carregue primeiro os municípios. Ausentes: " + ", ".join(missing)
            )
        with execucao_de_importacao(db, "campaign_registration_demo", checksum) as import_run:
            db.execute(
                delete(CampaignRegistration).where(
                    CampaignRegistration.data_origin == "synthetic-demo"
                )
            )
            db.add_all(CampaignRegistration(**item) for item in normalized)
            import_run.row_count = len(normalized)
    print(
        f"Cadastros sintéticos importados: {len(normalized)} em "
        f"{len(source_ids)} municípios."
    )
