"""Esquemas Pydantic de município."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict


class MunicipalityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    ibge_code: str
    tse_code: str | None
    name: str
    uf: str
    electorate_2026: int
    state_rank: int | None


class MunicipalityList(BaseModel):
    items: list[MunicipalityOut]
    total: int
    offset: int
    limit: int
