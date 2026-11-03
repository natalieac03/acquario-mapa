"""Esquemas Pydantic dos indicadores municipais."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict


class IndicatorDefinitionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    code: str
    ibge_indicator_id: int
    label: str
    short_label: str
    description: str
    unit: str
    value_format: str
    source_name: str
    source_url: str


class IndicatorCatalogItem(IndicatorDefinitionOut):
    available_years: list[int]
    coverage_by_year: dict[int, int]


class MunicipalityIndicatorOut(IndicatorDefinitionOut):
    reference_year: int
    value: float


class MunicipalityIndicatorList(BaseModel):
    ibge_code: str
    municipality_name: str
    items: list[MunicipalityIndicatorOut]


class IndicatorMunicipalityValue(BaseModel):
    ibge_code: str
    municipality_name: str
    value: float


class IndicatorMunicipalitySeries(BaseModel):
    indicator: IndicatorDefinitionOut
    reference_year: int
    coverage_count: int
    missing_count: int
    items: list[IndicatorMunicipalityValue]
