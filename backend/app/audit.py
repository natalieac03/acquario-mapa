"""Grava uma linha no log de auditoria (quem, o quê, de onde)."""

from __future__ import annotations

from typing import NotRequired, TypedDict, Unpack

from fastapi import Request
from sqlalchemy.orm import Session

from .models import AuditLog


class CamposDaAuditoria(TypedDict):
    action: str
    resource_type: str
    resource_id: NotRequired[str | None]
    user_id: NotRequired[str | None]
    metadata: NotRequired[dict[str, object] | None]


def add_audit_log(
    db: Session, request: Request, **campos: Unpack[CamposDaAuditoria]
) -> None:
    db.add(
        AuditLog(
            user_id=campos.get("user_id"),
            action=campos["action"],
            resource_type=campos["resource_type"],
            resource_id=campos.get("resource_id"),
            request_id=getattr(request.state, "request_id", None),
            metadata_json=campos.get("metadata") or {},
        )
    )
