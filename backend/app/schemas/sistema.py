"""Esquemas Pydantic de sistema: importações, auditoria, saúde."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


class ImportRunOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    source: str
    status: Literal["running", "succeeded", "failed"]
    row_count: int | None
    checksum_sha256: str | None
    error_summary: str | None
    started_at: datetime
    finished_at: datetime | None


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: str | None
    action: str
    resource_type: str
    resource_id: str | None
    request_id: str | None
    metadata_json: dict[str, object]
    created_at: datetime


class AuditLogList(BaseModel):
    items: list[AuditLogOut]
    total: int
    offset: int
    limit: int


class ApiMessage(BaseModel):
    message: str


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    service: str
    version: str
