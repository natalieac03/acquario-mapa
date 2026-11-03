"""Esquemas Pydantic do histórico eleitoral."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict


class ElectionCandidateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    tse_candidate_id: str
    number: str
    ballot_name: str
    full_name: str
    party: str
    party_name: str
    registration_status: str
    result_status: str
    state_votes: int
    state_share_pct: float
    state_rank: int
    municipalities_won: int


class ElectionContestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    election_year: int
    office_code: int
    office_name: str
    round_number: int
    election_date: str
    state_valid_votes: int
    municipality_count: int
    source_name: str
    source_url: str
    candidates: list[ElectionCandidateOut]


class ElectionMunicipalityValue(BaseModel):
    ibge_code: str
    municipality_name: str
    votes: int
    valid_votes: int
    share_pct: float
    won_municipality: bool


class ElectionCandidateMunicipalitySeries(BaseModel):
    contest: ElectionContestOut
    candidate: ElectionCandidateOut
    coverage_count: int
    items: list[ElectionMunicipalityValue]


class MunicipalityElectionCandidateResult(BaseModel):
    candidate: ElectionCandidateOut
    votes: int
    valid_votes: int
    share_pct: float
    won_municipality: bool


class MunicipalityElectionContestResult(BaseModel):
    contest_id: str
    election_year: int
    office_name: str
    round_number: int
    election_date: str
    results: list[MunicipalityElectionCandidateResult]


class MunicipalityElectionHistory(BaseModel):
    ibge_code: str
    municipality_name: str
    contests: list[MunicipalityElectionContestResult]
