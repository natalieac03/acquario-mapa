"""Importa o espectro ideológico dos partidos por onda do survey.

Valida escala, ondas, siglas, notas e derivações num registro (Partidos) antes de gravar.
"""

from __future__ import annotations

import argparse
import math
from dataclasses import dataclass, field

from sqlalchemy import delete

from ..database import SessionLocal
from ..models import PartyAlias, PartySpectrumScore, SpectrumSetting
from .comum import checksum_de, execucao_de_importacao, ler_json

SPECTRUM_SCHEMA_VERSIONS = (1,)


def spectrum_block(score: float, left_maximum: float, right_minimum: float) -> str:
    if score <= left_maximum:
        return "left"
    if score >= right_minimum:
        return "right"
    return "center"


def read_spectrum_score(raw_value: object, label: str) -> float | None:
    if raw_value is None:
        return None
    if isinstance(raw_value, bool):
        raise SystemExit(f"Nota booleana inválida em {label}.")
    try:
        score = float(raw_value)
    except (TypeError, ValueError) as error:
        raise SystemExit(f"Nota não numérica em {label}.") from error
    if not math.isfinite(score) or not 0 <= score <= 10:
        raise SystemExit(f"Nota fora do intervalo de 0 a 10 em {label}.")
    return score


@dataclass
class Escala:
    scale: dict
    thresholds: dict
    minimum: float
    maximum: float
    left_maximum: float
    right_minimum: float


@dataclass
class Partidos:
    raw: dict[str, dict[str, object]] = field(default_factory=dict)
    scores: dict[str, dict[int, float]] = field(default_factory=dict)
    aliases: dict[str, list[str]] = field(default_factory=dict)
    alias_owner: dict[str, str] = field(default_factory=dict)
    derived: dict[str, dict[int, list[str]]] = field(default_factory=dict)


def _ler_cabecalho(payload: object) -> tuple[dict, list, object]:
    if not isinstance(payload, dict):
        raise SystemExit("O espectro partidário precisa conter um objeto JSON.")
    metadata = payload.get("metadata")
    raw_parties = payload.get("parties")
    if not isinstance(metadata, dict) or not isinstance(raw_parties, list) or not raw_parties:
        raise SystemExit("Metadados ou partidos do espectro estão ausentes.")
    schema_version = metadata.get("schemaVersion")
    if schema_version not in SPECTRUM_SCHEMA_VERSIONS:
        supported = ", ".join(str(version) for version in SPECTRUM_SCHEMA_VERSIONS)
        raise SystemExit(
            f"Versão de schema não suportada: {schema_version}. Suportadas: {supported}."
        )
    return metadata, raw_parties, schema_version


def _ler_escala(metadata: dict) -> Escala:
    scale = metadata.get("scale")
    thresholds = metadata.get("blockThresholds")
    if not isinstance(scale, dict) or not isinstance(thresholds, dict):
        raise SystemExit("A escala ou os limiares de bloco do espectro estão ausentes.")
    try:
        scale_minimum = float(scale["minimum"])
        scale_maximum = float(scale["maximum"])
        left_maximum = float(thresholds["leftMaximum"])
        right_minimum = float(thresholds["rightMinimum"])
    except (KeyError, TypeError, ValueError) as error:
        raise SystemExit("Escala ou limiares de bloco não numéricos.") from error
    if (scale_minimum, scale_maximum) != (0.0, 10.0):
        raise SystemExit("A escala do espectro precisa ir de 0 a 10.")
    if not scale_minimum <= left_maximum < right_minimum <= scale_maximum:
        raise SystemExit(
            "Limiares incoerentes: leftMaximum precisa ser menor que rightMinimum "
            "e ambos dentro da escala."
        )
    return Escala(scale, thresholds, scale_minimum, scale_maximum, left_maximum, right_minimum)


def _ler_onda(raw_wave: object, waves: dict) -> int:
    if not isinstance(raw_wave, dict):
        raise SystemExit("Há uma onda do survey inválida.")
    try:
        wave_year = int(raw_wave["year"])
        respondents = int(raw_wave["respondents"])
    except (KeyError, TypeError, ValueError) as error:
        raise SystemExit("Ano ou número de respondentes inválido em uma onda.") from error
    if wave_year in waves or not 1900 <= wave_year <= 2200 or respondents <= 0:
        raise SystemExit(f"Onda inválida ou duplicada: {wave_year}.")
    for campo in ("institution", "citation", "doi"):
        if not str(raw_wave.get(campo, "")).strip():
            raise SystemExit(f"Campo {campo} ausente na onda {wave_year}.")
    if not str(raw_wave.get("url", "")).startswith("https://"):
        raise SystemExit(f"A URL oficial da onda {wave_year} é inválida.")
    return wave_year


def _ler_ondas(metadata: dict) -> dict[int, dict[str, object]]:
    raw_waves = metadata.get("waves")
    if not isinstance(raw_waves, list) or not raw_waves:
        raise SystemExit("As ondas do survey estão ausentes.")
    waves: dict[int, dict[str, object]] = {}
    for raw_wave in raw_waves:
        waves[_ler_onda(raw_wave, waves)] = raw_wave
    return waves


def _ler_ondas_por_eleicao(metadata: dict, waves: dict) -> dict[int, int]:
    raw_wave_by_year = metadata.get("waveByElectionYear")
    if not isinstance(raw_wave_by_year, dict) or not raw_wave_by_year:
        raise SystemExit("O mapa de ondas por ano eleitoral está ausente.")
    wave_by_election_year: dict[int, int] = {}
    for raw_election_year, raw_wave_year in raw_wave_by_year.items():
        try:
            election_year = int(raw_election_year)
            wave_year = int(raw_wave_year)
        except (TypeError, ValueError) as error:
            raise SystemExit(f"Mapa de ondas inválido em {raw_election_year}.") from error
        if not 1900 <= election_year <= 2200 or wave_year not in waves:
            raise SystemExit(
                f"O ano eleitoral {election_year} aponta para uma onda inexistente."
            )
        wave_by_election_year[election_year] = wave_year
    return wave_by_election_year


def _ler_numeros(raw_numbers: list, code: str) -> None:
    tse_numbers: list[int] = []
    for raw_number in raw_numbers:
        if isinstance(raw_number, bool) or not isinstance(raw_number, int):
            raise SystemExit(f"Número de urna inválido no partido {code}.")
        if not 10 <= raw_number <= 99 or raw_number in tse_numbers:
            raise SystemExit(f"Número de urna fora do intervalo em {code}.")
        tse_numbers.append(raw_number)


def _ler_siglas(raw_aliases: list, code: str, alias_owner: dict[str, str]) -> list[str]:
    aliases: list[str] = []
    for raw_alias in raw_aliases:
        alias = str(raw_alias).strip().upper()
        if not alias or len(alias) > 60:
            raise SystemExit(f"Sigla inválida no partido {code}.")
        if alias in aliases:
            raise SystemExit(f"Sigla repetida no partido {code}: {alias}.")
        owner = alias_owner.get(alias)
        if owner is not None and owner != code:
            raise SystemExit(
                f"A sigla {alias} aponta para dois partidos: {owner} e {code}."
            )
        alias_owner[alias] = code
        aliases.append(alias)
    if code.upper() not in aliases:
        raise SystemExit(f"O partido {code} não lista a própria sigla entre os aliases.")
    return aliases


def _ler_notas(raw_scores: dict, code: str, waves: dict) -> dict[int, float]:
    if set(raw_scores) != {str(wave_year) for wave_year in waves}:
        raise SystemExit(f"O partido {code} não cobre exatamente as ondas do survey.")
    party_scores: dict[int, float] = {}
    for raw_wave_year, raw_score in raw_scores.items():
        wave_year = int(raw_wave_year)
        score = read_spectrum_score(raw_score, f"{code}/{wave_year}")
        if score is not None:
            party_scores[wave_year] = score
    return party_scores


def _ler_partido(raw_party: object, partidos: Partidos, waves: dict) -> None:
    if not isinstance(raw_party, dict):
        raise SystemExit("Há um partido inválido no espectro.")
    code = str(raw_party.get("code", "")).strip()
    name = str(raw_party.get("name", "")).strip()
    raw_numbers = raw_party.get("tseNumbers")
    raw_aliases = raw_party.get("aliases")
    raw_scores = raw_party.get("scores")
    if not code or code in partidos.raw or not name:
        raise SystemExit(f"Partido ausente ou duplicado: {code or '?'}.")
    if (
        not isinstance(raw_numbers, list)
        or not raw_numbers
        or not isinstance(raw_aliases, list)
        or not raw_aliases
        or not isinstance(raw_scores, dict)
    ):
        raise SystemExit(f"Números, siglas ou notas inválidos no partido {code}.")
    _ler_numeros(raw_numbers, code)
    aliases = _ler_siglas(raw_aliases, code, partidos.alias_owner)
    party_scores = _ler_notas(raw_scores, code, waves)
    partidos.raw[code] = raw_party
    partidos.scores[code] = party_scores
    partidos.aliases[code] = aliases


def _origens_da_derivacao(
    code: str, wave_year: int, raw_sources: list, partidos: Partidos
) -> list[str]:
    source_scores: list[float] = []
    sources: list[str] = []
    for raw_source in raw_sources:
        origin = str(raw_source).strip()
        if origin not in partidos.raw or origin == code:
            raise SystemExit(
                f"A sigla de origem {origin or '?'} de {code}/{wave_year} "
                "não existe no registro."
            )
        if wave_year not in partidos.scores[origin]:
            raise SystemExit(
                f"A sigla de origem {origin} não tem nota na onda {wave_year}."
            )
        source_scores.append(partidos.scores[origin][wave_year])
        sources.append(origin)
    expected = sum(source_scores) / len(source_scores)
    if abs(expected - partidos.scores[code][wave_year]) > 0.005:
        raise SystemExit(
            f"A nota derivada de {code}/{wave_year} não é a média das siglas de origem."
        )
    return sources


def _ler_derivacoes(partidos: Partidos, waves: dict) -> None:
    for code, raw_party in partidos.raw.items():
        raw_derived = raw_party.get("derivedFrom", {})
        if not isinstance(raw_derived, dict):
            raise SystemExit(f"O bloco derivedFrom do partido {code} é inválido.")
        derived_waves: dict[int, list[str]] = {}
        for raw_wave_year, raw_sources in raw_derived.items():
            wave_year = int(raw_wave_year)
            if wave_year not in waves or wave_year not in partidos.scores[code]:
                raise SystemExit(f"Derivação sem nota correspondente em {code}/{raw_wave_year}.")
            if not isinstance(raw_sources, list) or len(raw_sources) < 2:
                raise SystemExit(f"A derivação de {code}/{wave_year} precisa de duas siglas.")
            derived_waves[wave_year] = _origens_da_derivacao(code, wave_year, raw_sources, partidos)
        partidos.derived[code] = derived_waves


def _linhas(partidos: Partidos, waves: dict, escala: Escala) -> tuple[list, list]:
    normalized_scores: list[dict[str, object]] = []
    normalized_aliases: list[dict[str, object]] = []
    for code, raw_party in partidos.raw.items():
        for alias in partidos.aliases[code]:
            normalized_aliases.append({"alias": alias, "party_code": code})
        derived = partidos.derived[code]
        for wave_year, score in sorted(partidos.scores[code].items()):
            wave = waves[wave_year]
            normalized_scores.append(
                {
                    "party_code": code,
                    "party_name": str(raw_party["name"]).strip(),
                    "tse_numbers": [int(number) for number in raw_party["tseNumbers"]],
                    "wave_year": wave_year,
                    "score": score,
                    "block": spectrum_block(score, escala.left_maximum, escala.right_minimum),
                    "is_derived": wave_year in derived,
                    "derived_from": derived.get(wave_year, []),
                    "source_institution": str(wave["institution"]),
                    "source_citation": str(wave["citation"]),
                    "source_doi": str(wave["doi"]),
                    "source_url": str(wave["url"]),
                }
            )
    if not normalized_scores:
        raise SystemExit("Nenhuma nota válida foi encontrada no espectro.")
    return normalized_scores, normalized_aliases


def _configuracoes(
    cabecalho: tuple[dict, object, list[str]], escala: Escala, ondas: tuple[dict, dict]
) -> dict:
    metadata, schema_version, limitations = cabecalho
    waves, wave_by_election_year = ondas
    return {
        "registry": {
            "schema_version": int(schema_version),
            "title": str(metadata.get("title", "")),
            "description": str(metadata.get("description", "")),
            "limitations": limitations,
        },
        "scale": {
            "minimum": escala.minimum,
            "maximum": escala.maximum,
            "minimum_label": str(escala.scale.get("minimumLabel", "")),
            "maximum_label": str(escala.scale.get("maximumLabel", "")),
        },
        "block_thresholds": {
            "left_maximum": escala.left_maximum,
            "right_minimum": escala.right_minimum,
            "rationale": str(escala.thresholds.get("rationale", "")),
        },
        "wave_by_election_year": {
            str(election_year): wave_year
            for election_year, wave_year in sorted(wave_by_election_year.items())
        },
        "waves": {
            str(wave_year): {
                "year": wave_year,
                "respondents": int(wave["respondents"]),
                "institution": str(wave["institution"]),
                "citation": str(wave["citation"]),
                "doi": str(wave["doi"]),
                "url": str(wave["url"]),
            }
            for wave_year, wave in sorted(waves.items())
        },
    }


def import_party_spectrum(args: argparse.Namespace) -> None:
    source_bytes, payload = ler_json(args.file)
    metadata, raw_parties, schema_version = _ler_cabecalho(payload)
    escala = _ler_escala(metadata)
    waves = _ler_ondas(metadata)
    wave_by_election_year = _ler_ondas_por_eleicao(metadata, waves)
    limitations = [str(item) for item in metadata.get("limitations", []) if str(item).strip()]
    if not limitations:
        raise SystemExit("As limitações metodológicas do espectro estão ausentes.")

    partidos = Partidos()
    for raw_party in raw_parties:
        _ler_partido(raw_party, partidos, waves)
    _ler_derivacoes(partidos, waves)
    normalized_scores, normalized_aliases = _linhas(partidos, waves, escala)
    settings = _configuracoes(
        (metadata, schema_version, limitations), escala, (waves, wave_by_election_year)
    )

    checksum = checksum_de(source_bytes)
    with (
        SessionLocal() as db,
        execucao_de_importacao(db, "party_spectrum", checksum) as import_run,
    ):
        db.execute(delete(PartySpectrumScore))
        db.execute(delete(PartyAlias))
        db.execute(delete(SpectrumSetting))
        db.flush()
        db.add_all(PartySpectrumScore(**item) for item in normalized_scores)
        db.add_all(PartyAlias(**item) for item in normalized_aliases)
        db.add_all(
            SpectrumSetting(key=key, value_json=value) for key, value in settings.items()
        )
        import_run.row_count = len(normalized_scores)

    print(
        f"Espectro partidário importado: {len(partidos.raw)} partidos, "
        f"{len(normalized_scores)} notas em {len(waves)} ondas e "
        f"{len(normalized_aliases)} siglas."
    )
