"""Esquemas Pydantic dos cadastros de apoiadores e do resumo agregado.

Resumo: contagem null = grupo com 1 a 4 cadastros no recorte, não revelada (k-anonimato) e
somada em suppressed_municipality_count; by_status sai null pelo mesmo limiar.
"""

from __future__ import annotations

import re
from datetime import UTC, date, datetime, timedelta
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app import estado

RegistrationSource = Literal["field", "event", "digital", "referral"]


RegistrationStatus = Literal["pending", "contacted", "completed", "revoked"]


RegistrationWriteStatus = Literal["pending", "contacted", "completed"]


GeocodePrecision = Literal["cep_centroid", "neighborhood", "municipality"]


class RegistrationCreate(BaseModel):
    external_reference: str | None = Field(default=None, max_length=200)
    municipality_ibge_code: str = Field(pattern=r"^\d{7}$")
    cep: str = Field(min_length=8, max_length=9)
    neighborhood: str = Field(min_length=1, max_length=160)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    geocode_precision: GeocodePrecision = "municipality"
    source: RegistrationSource
    follow_up_status: RegistrationWriteStatus = "pending"
    consent_at: datetime
    consent_channel: str = Field(min_length=2, max_length=80)
    consent_version: str = Field(min_length=1, max_length=40)
    retention_until: date

    @field_validator("external_reference")
    @classmethod
    def normalize_external_reference(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = " ".join(value.split())
        return normalized or None

    @field_validator("neighborhood", "consent_channel", "consent_version")
    @classmethod
    def normalize_registration_text(cls, value: str) -> str:
        normalized = " ".join(value.split())
        if not normalized:
            raise ValueError("O campo não pode ficar vazio.")
        return normalized

    @field_validator("cep")
    @classmethod
    def normalize_cep(cls, value: str) -> str:
        digits = re.sub(r"\D", "", value)
        if len(digits) != 8:
            raise ValueError("O CEP precisa ter 8 números.")
        numero = int(digits)
        if not any(inicio <= numero <= fim for inicio, fim in estado.CEP_FAIXAS):
            raise ValueError(f"O CEP precisa pertencer a {estado.NOME}.")
        return digits

    @model_validator(mode="after")
    def validate_registration_dates_and_coordinates(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Latitude e longitude devem ser informadas juntas.")
        if self.consent_at.tzinfo is None:
            raise ValueError("O horário do consentimento precisa informar o fuso.")
        if self.consent_at > datetime.now(UTC) + timedelta(minutes=5):
            raise ValueError("O consentimento não pode estar no futuro.")
        if self.retention_until < self.consent_at.date():
            raise ValueError("A retenção não pode terminar antes do consentimento.")
        if self.geocode_precision != "municipality" and self.latitude is None:
            raise ValueError("A precisão informada exige coordenadas.")
        if self.latitude is not None and self.longitude is not None and not (
            estado.LATITUDE_MIN <= self.latitude <= estado.LATITUDE_MAX
            and estado.LONGITUDE_MIN <= self.longitude <= estado.LONGITUDE_MAX
        ):
            raise ValueError(f"As coordenadas precisam estar {estado.EM_NOME}.")
        return self


class RegistrationUpdate(BaseModel):
    follow_up_status: RegistrationWriteStatus | None = None
    revoke_consent: bool = False

    @model_validator(mode="after")
    def validate_update(self):
        if self.follow_up_status is None and not self.revoke_consent:
            raise ValueError("Informe um novo acompanhamento ou revogue o consentimento.")
        if self.follow_up_status is not None and self.revoke_consent:
            raise ValueError("Atualize o acompanhamento ou revogue, não os dois ao mesmo tempo.")
        return self


class RegistrationOut(BaseModel):
    id: str
    municipality_ibge_code: str
    municipality_name: str
    cep_prefix: str
    neighborhood: str
    latitude: float | None
    longitude: float | None
    geocode_precision: GeocodePrecision
    source: RegistrationSource
    follow_up_status: RegistrationStatus
    consent_at: datetime
    consent_channel: str
    consent_version: str
    retention_until: date
    data_origin: Literal["manual", "import", "synthetic-demo"]
    created_at: datetime
    updated_at: datetime
    revoked_at: datetime | None


class RegistrationList(BaseModel):
    items: list[RegistrationOut]
    total: int
    offset: int
    limit: int


class RegistrationImportRequest(BaseModel):
    items: list[RegistrationCreate] = Field(min_length=1, max_length=1000)


class RegistrationImportResult(BaseModel):
    imported_count: int
    items: list[RegistrationOut]


class RegistrationMunicipalitySummary(BaseModel):
    municipality_ibge_code: str
    municipality_name: str
    count: int | None
    recent_count: int | None
    pending_count: int | None


class RegistrationClusterSummary(BaseModel):
    municipality_ibge_code: str
    municipality_name: str
    neighborhood: str
    cep_prefix: str
    latitude: float
    longitude: float
    count: int
    recent_count: int
    pending_count: int


class RegistrationSummary(BaseModel):
    privacy_threshold: int
    reference_date: date
    window: Literal["30", "90", "all"]
    recent_days: int
    total_active: int
    municipality_count: int
    suppressed_municipality_count: int
    suppressed_cluster_count: int
    by_status: dict[str, int | None]
    by_source: dict[str, int | None]
    municipalities: list[RegistrationMunicipalitySummary]
    clusters: list[RegistrationClusterSummary]
