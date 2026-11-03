"""Utilidades comuns das importações da CLI.

ler_json devolve os bytes (para o checksum) e o JSON. execucao_de_importacao registra a
ImportRun: "running" antes, "succeeded" no fim; qualquer erro no bloco (ou no commit final)
desfaz a carga e grava "failed" com o resumo do erro antes de propagá-lo.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from sqlalchemy.orm import Session

from ..models import ImportRun, utcnow

DADOS_DIR = Path(__file__).resolve().parents[2] / "data"

# Comportamento de antes, para quando o snapshot ainda está pendente: sem anos
# declarados não há de onde tirar a regra.
ANOS_DO_HISTORICO_SEM_SNAPSHOT = (2018, 2022)
ANO_DO_ELEITORADO_SEM_SNAPSHOT = 2026


def anos_declarados(metadata: object) -> tuple[int, ...] | None:
    """Anos em metadata["years"]; None se o snapshot estiver pendente ou sem anos."""
    if not isinstance(metadata, dict) or metadata.get("status") == "pendente":
        return None
    anos = metadata.get("years")
    if not isinstance(anos, list) or not anos:
        return None
    try:
        return tuple(sorted({int(ano) for ano in anos}))
    except (TypeError, ValueError):
        return None


def anos_eleitorais_dos_snapshots(pasta: Path = DADOS_DIR) -> tuple[int, ...] | None:
    """Anos de eleição do election-history e do party-votes; None se ambos pendentes."""
    anos: set[int] = set()
    for nome in ("election-history.json", "party-votes.json"):
        caminho = pasta / nome
        if not caminho.is_file():
            continue
        payload = json.loads(caminho.read_text(encoding="utf-8"))
        declarados = anos_declarados(payload.get("metadata"))
        anos.update(declarados or ())
    return tuple(sorted(anos)) or None


def ler_json(arquivo: str) -> tuple[bytes, object]:
    source_bytes = Path(arquivo).resolve().read_bytes()
    return source_bytes, json.loads(source_bytes.decode("utf-8"))


def checksum_de(source_bytes: bytes) -> str:
    return hashlib.sha256(source_bytes).hexdigest()


@contextmanager
def execucao_de_importacao(db: Session, source: str, checksum: str) -> Iterator[ImportRun]:
    import_run = ImportRun(
        source=source,
        status="running",
        row_count=0,
        checksum_sha256=checksum,
    )
    db.add(import_run)
    db.commit()
    try:
        yield import_run
        import_run.status = "succeeded"
        import_run.finished_at = utcnow()
        db.commit()
    except Exception as error:
        db.rollback()
        failed_run = db.get(ImportRun, import_run.id)
        if failed_run:
            failed_run.status = "failed"
            failed_run.error_summary = str(error)[:1000]
            failed_run.finished_at = utcnow()
            db.commit()
        raise
