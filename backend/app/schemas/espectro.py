"""Esquemas Pydantic do espectro ideológico."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict

SpectrumBlock = Literal["left", "center", "right"]


class SpectrumScaleOut(BaseModel):
    minimum: float
    maximum: float
    minimum_label: str
    maximum_label: str


class SpectrumBlockThresholdsOut(BaseModel):
    left_maximum: float
    right_minimum: float
    rationale: str


class SpectrumWaveOut(BaseModel):
    year: int
    respondents: int
    institution: str
    citation: str
    doi: str
    url: str


class PartySpectrumScoreOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    wave_year: int
    score: float
    block: SpectrumBlock
    is_derived: bool
    derived_from: list[str]
    source_institution: str
    source_citation: str
    source_doi: str
    source_url: str


class PartySpectrumOut(BaseModel):
    code: str
    name: str
    tse_numbers: list[int]
    aliases: list[str]
    scores: list[PartySpectrumScoreOut]


class PartySpectrumRegistry(BaseModel):
    schema_version: int
    title: str
    description: str
    scale: SpectrumScaleOut
    block_thresholds: SpectrumBlockThresholdsOut
    wave_by_election_year: dict[int, int]
    waves: list[SpectrumWaveOut]
    limitations: list[str]
    parties: list[PartySpectrumOut]


class SpectrumContestOut(BaseModel):
    contest_id: str
    election_year: int
    office_code: int
    office_name: str
    round_number: int
    election_date: str
    state_valid_votes: int
    municipality_count: int
    wave_year: int


class SpectrumUnscoredParty(BaseModel):
    party: str
    votes: int


class SpectrumBlockShares(BaseModel):
    left_votes: int
    center_votes: int
    right_votes: int
    left_pct: float
    center_pct: float
    right_pct: float


class SpectrumMunicipalityIndex(BaseModel):
    ibge_code: str
    municipality_name: str
    spectrum_index: float | None
    total_votes: int
    scored_votes: int
    unscored_votes: int
    coverage_pct: float
    blocks: SpectrumBlockShares
    unscored_parties: list[SpectrumUnscoredParty]


class SpectrumMunicipalitySeries(BaseModel):
    contest: SpectrumContestOut
    wave_year: int
    scale: SpectrumScaleOut
    block_thresholds: SpectrumBlockThresholdsOut
    coverage_count: int
    missing_count: int
    items: list[SpectrumMunicipalityIndex]
