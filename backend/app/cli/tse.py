"""Importa o histórico municipal oficial de Presidente e Governador (TSE).

O conjunto de anos do snapshot é configurável (scripts/ajustar_anos.py pode remover um ano
inteiro), então a validação exige CONSISTÊNCIA entre metadata e conteúdo, não uma contagem
fixa que envelhece a cada eleição.
"""

from __future__ import annotations

import argparse
from collections import defaultdict
from dataclasses import dataclass, field

from sqlalchemy import delete, select

from app import estado

from ..database import SessionLocal
from ..models import ElectionCandidate, ElectionContest, Municipality, MunicipalityElectionResult
from .comum import (
    ANOS_DO_HISTORICO_SEM_SNAPSHOT,
    anos_declarados,
    checksum_de,
    execucao_de_importacao,
    ler_json,
)

CAMPOS_DA_CANDIDATURA = ("number", "ballotName", "fullName", "party", "partyName")


@dataclass
class Historico:
    contests: list[dict[str, object]] = field(default_factory=list)
    candidates: list[dict[str, object]] = field(default_factory=list)
    results: list[dict[str, object]] = field(default_factory=list)
    anos: tuple[int, ...] = ANOS_DO_HISTORICO_SEM_SNAPSHOT


def _ler_cabecalho(payload: object) -> tuple[list, tuple[str, str]]:
    if not isinstance(payload, dict):
        raise SystemExit("O histórico TSE precisa conter um objeto JSON.")
    metadata = payload.get("metadata")
    raw_contests = payload.get("contests")
    if not isinstance(metadata, dict) or not isinstance(raw_contests, list):
        raise SystemExit("Metadados ou pleitos do histórico TSE estão ausentes.")
    declared_contests = int(metadata.get("contestCount", -1))
    if (
        metadata.get("state") != estado.UF
        or int(metadata.get("municipalityCount", -1)) != estado.MUNICIPIOS
        or declared_contests != len(raw_contests)
        or not raw_contests
    ):
        raise SystemExit(
            f"O histórico precisa cobrir os {estado.MUNICIPIOS} municípios {estado.DE_NOME} "
            "e ter contestCount "
            f"igual ao número de pleitos (declarado {declared_contests}, "
            f"encontrado {len(raw_contests)})."
        )
    source_url = str(metadata.get("sourceUrl", ""))
    source_name = str(metadata.get("source", ""))
    if not source_url.startswith("https://") or not source_name:
        raise SystemExit("A fonte oficial do histórico TSE é inválida.")
    return raw_contests, (source_name, source_url)


def _numeros_do_pleito(
    raw_contest: object, seen_contests: set[str], anos: tuple[int, ...]
) -> dict[str, object]:
    if not isinstance(raw_contest, dict):
        raise SystemExit("Há um pleito inválido no histórico TSE.")
    contest_id = str(raw_contest.get("id", ""))
    try:
        year = int(raw_contest["electionYear"])
        office_code = int(raw_contest["officeCode"])
        round_number = int(raw_contest["round"])
        state_valid_votes = int(raw_contest["stateValidVotes"])
        municipality_count = int(raw_contest["municipalityCount"])
    except (KeyError, TypeError, ValueError) as error:
        invalid_contest = contest_id or "?"
        raise SystemExit(
            f"Campos numéricos inválidos no pleito {invalid_contest}."
        ) from error
    if (
        not contest_id
        or contest_id in seen_contests
        or year not in anos
        or office_code not in (1, 3)
        or round_number not in (1, 2)
        or municipality_count != estado.MUNICIPIOS
        or state_valid_votes <= 0
    ):
        raise SystemExit(f"Pleito inválido ou duplicado: {contest_id or '?'}.")
    return {
        "id": contest_id,
        "election_year": year,
        "office_code": office_code,
        "round_number": round_number,
        "state_valid_votes": state_valid_votes,
        "municipality_count": municipality_count,
    }


def _ler_candidatura(
    raw_candidate: object, contest_id: str, total_candidatos: int, ja_lidas: dict
) -> dict[str, object]:
    if not isinstance(raw_candidate, dict):
        raise SystemExit(f"Candidatura inválida em {contest_id}.")
    candidate_id = str(raw_candidate.get("id", ""))
    if not candidate_id or candidate_id in ja_lidas:
        raise SystemExit(f"Candidatura ausente ou duplicada em {contest_id}.")
    try:
        state_votes = int(raw_candidate["stateVotes"])
        state_share_pct = float(raw_candidate["stateSharePct"])
        state_rank = int(raw_candidate["stateRank"])
        municipalities_won = int(raw_candidate["municipalitiesWon"])
    except (KeyError, TypeError, ValueError) as error:
        raise SystemExit(
            f"Totais inválidos na candidatura {candidate_id}/{contest_id}."
        ) from error
    for campo in CAMPOS_DA_CANDIDATURA:
        if not str(raw_candidate.get(campo, "")).strip():
            raise SystemExit(
                f"Campo {campo} ausente na candidatura {candidate_id}/{contest_id}."
            )
    if (
        state_votes < 0
        or not 0 <= state_share_pct <= 100
        or not 1 <= state_rank <= total_candidatos
        or not 0 <= municipalities_won <= estado.MUNICIPIOS
    ):
        raise SystemExit(f"Totais fora do intervalo em {candidate_id}/{contest_id}.")
    return {
        "id": f"{contest_id}:{candidate_id}",
        "contest_id": contest_id,
        "tse_candidate_id": candidate_id,
        "number": str(raw_candidate["number"]),
        "ballot_name": str(raw_candidate["ballotName"]),
        "full_name": str(raw_candidate["fullName"]),
        "party": str(raw_candidate["party"]),
        "party_name": str(raw_candidate["partyName"]),
        "registration_status": str(raw_candidate.get("registrationStatus", "")),
        "result_status": str(raw_candidate.get("resultStatus", "")),
        "state_votes": state_votes,
        "state_share_pct": state_share_pct,
        "state_rank": state_rank,
        "municipalities_won": municipalities_won,
    }


def _ler_candidaturas(
    raw_candidates: list, contest_id: str, historico: Historico
) -> dict[str, dict]:
    candidate_by_id: dict[str, dict[str, object]] = {}
    for raw_candidate in raw_candidates:
        normalizada = _ler_candidatura(
            raw_candidate, contest_id, len(raw_candidates), candidate_by_id
        )
        candidate_by_id[str(normalizada["tse_candidate_id"])] = raw_candidate
        historico.candidates.append(normalizada)
    return candidate_by_id


def _votos_do_municipio(
    contest_id: str, ibge_code: str, raw_result: object, candidate_by_id: dict
) -> tuple[int, dict[str, int], str]:
    if len(str(ibge_code)) != 7 or not str(ibge_code).isdigit() or not isinstance(raw_result, dict):
        raise SystemExit(f"Resultado municipal inválido em {contest_id}/{ibge_code}.")
    try:
        valid_votes = int(raw_result["validVotes"])
    except (KeyError, TypeError, ValueError) as error:
        raise SystemExit(
            f"Votos válidos inválidos em {contest_id}/{ibge_code}."
        ) from error
    raw_votes = raw_result.get("votes")
    winner_id = str(raw_result.get("winnerCandidateId", ""))
    if valid_votes <= 0 or not isinstance(raw_votes, dict):
        raise SystemExit(f"Resultado vazio em {contest_id}/{ibge_code}.")
    unknown_candidates = set(raw_votes) - set(candidate_by_id)
    if unknown_candidates or winner_id not in candidate_by_id:
        raise SystemExit(f"Candidatura desconhecida em {contest_id}/{ibge_code}.")
    votes_by_candidate: dict[str, int] = {}
    for candidate_id in candidate_by_id:
        try:
            votes = int(raw_votes.get(candidate_id, 0))
        except (TypeError, ValueError) as error:
            raise SystemExit(
                f"Votos inválidos em {contest_id}/{ibge_code}/{candidate_id}."
            ) from error
        if votes < 0:
            raise SystemExit(f"Votos negativos em {contest_id}/{ibge_code}.")
        votes_by_candidate[candidate_id] = votes
    if sum(votes_by_candidate.values()) != valid_votes:
        raise SystemExit(f"Votos não fecham em {contest_id}/{ibge_code}.")
    maximum = max(votes_by_candidate.values())
    if votes_by_candidate[winner_id] != maximum:
        raise SystemExit(f"Vencedor municipal divergente em {contest_id}/{ibge_code}.")
    return valid_votes, votes_by_candidate, winner_id


def _ler_resultados(
    contest_id: str, municipalities: dict, candidate_by_id: dict, historico: Historico
) -> tuple[int, dict[str, int], dict[str, int]]:
    candidate_totals = {candidate_id: 0 for candidate_id in candidate_by_id}
    winner_counts: dict[str, int] = defaultdict(int)
    contest_valid_total = 0
    for ibge_code, raw_result in municipalities.items():
        valid_votes, votes_by_candidate, winner_id = _votos_do_municipio(
            contest_id, ibge_code, raw_result, candidate_by_id
        )
        winner_counts[winner_id] += 1
        contest_valid_total += valid_votes
        for candidate_id, votes in votes_by_candidate.items():
            candidate_totals[candidate_id] += votes
            historico.results.append(
                {
                    "contest_id": contest_id,
                    "candidate_id": f"{contest_id}:{candidate_id}",
                    "municipality_ibge_code": str(ibge_code),
                    "votes": votes,
                    "valid_votes": valid_votes,
                    "share_pct": votes / valid_votes * 100,
                    "won_municipality": candidate_id == winner_id,
                }
            )
    return contest_valid_total, candidate_totals, winner_counts


def _ler_pleito(
    raw_contest: object, seen_contests: set[str], fonte: tuple[str, str], historico: Historico
) -> None:
    numeros = _numeros_do_pleito(raw_contest, seen_contests, historico.anos)
    contest_id = str(numeros["id"])
    seen_contests.add(contest_id)
    raw_candidates = raw_contest.get("candidates")
    municipalities = raw_contest.get("municipalities")
    if (
        not isinstance(raw_candidates, list)
        or len(raw_candidates) < 2
        or not isinstance(municipalities, dict)
        or len(municipalities) != estado.MUNICIPIOS
    ):
        raise SystemExit(f"Candidaturas ou cobertura inválida em {contest_id}.")

    candidate_by_id = _ler_candidaturas(raw_candidates, contest_id, historico)
    contest_valid_total, candidate_totals, winner_counts = _ler_resultados(
        contest_id, municipalities, candidate_by_id, historico
    )
    if contest_valid_total != numeros["state_valid_votes"]:
        raise SystemExit(f"Total estadual não fecha em {contest_id}.")
    for candidate_id, raw_candidate in candidate_by_id.items():
        if (
            candidate_totals[candidate_id] != int(raw_candidate["stateVotes"])
            or winner_counts[candidate_id] != int(raw_candidate["municipalitiesWon"])
        ):
            raise SystemExit(f"Totais municipais divergem em {contest_id}/{candidate_id}.")

    source_name, source_url = fonte
    historico.contests.append(
        {
            "id": contest_id,
            "election_year": numeros["election_year"],
            "office_code": numeros["office_code"],
            "office_name": str(raw_contest["officeName"]),
            "round_number": numeros["round_number"],
            "election_date": str(raw_contest["electionDate"]),
            "generated_at_source": str(raw_contest["generatedAt"]),
            "state_valid_votes": numeros["state_valid_votes"],
            "municipality_count": numeros["municipality_count"],
            "source_name": source_name,
            "source_url": source_url,
        }
    )


def import_tse_history(args: argparse.Namespace) -> None:
    source_bytes, payload = ler_json(args.file)
    raw_contests, fonte = _ler_cabecalho(payload)
    historico = Historico(
        anos=anos_declarados(payload["metadata"]) or ANOS_DO_HISTORICO_SEM_SNAPSHOT
    )
    seen_contests: set[str] = set()
    for raw_contest in raw_contests:
        _ler_pleito(raw_contest, seen_contests, fonte, historico)

    checksum = checksum_de(source_bytes)
    with SessionLocal() as db:
        municipality_ids = set(db.scalars(select(Municipality.ibge_code)))
        source_ids = {
            str(result["municipality_ibge_code"]) for result in historico.results
        }
        if len(municipality_ids) != estado.MUNICIPIOS or municipality_ids != source_ids:
            raise SystemExit(
                f"Carregue primeiro os {estado.MUNICIPIOS} municípios com seed-municipalities."
            )
        with execucao_de_importacao(db, "tse_election_history", checksum) as import_run:
            db.execute(delete(MunicipalityElectionResult))
            db.execute(delete(ElectionCandidate))
            db.execute(delete(ElectionContest))
            db.add_all(ElectionContest(**item) for item in historico.contests)
            db.flush()
            db.add_all(ElectionCandidate(**item) for item in historico.candidates)
            db.flush()
            db.add_all(MunicipalityElectionResult(**item) for item in historico.results)
            import_run.row_count = len(historico.results)

    print(
        f"Histórico TSE importado: {len(historico.contests)} pleitos, "
        f"{len(historico.candidates)} séries e {len(historico.results)} valores municipais."
    )
