"""Anos que a CLI aceita saem dos metadados dos snapshots; pendente mantém a regra de antes.

seed-municipalities exige eleitorado posterior a todas as eleições do election-history e do
party-votes; import-tse-history aceita só pleitos dos anos que o próprio histórico declara.
Sem anos declarados (snapshot pendente), valem 2026 e (2018, 2022), como antes.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from app import estado
from app.cli import comum, municipios, tse


def _gravar(pasta: Path, nome: str, metadata: dict) -> None:
    (pasta / nome).write_text(json.dumps({"metadata": metadata}), encoding="utf-8")


def test_anos_declarados_ignora_pendente_e_lista_vazia():
    assert comum.anos_declarados({"years": [2022, 2018, 2022]}) == (2018, 2022)
    assert comum.anos_declarados({"status": "pendente", "years": [2018]}) is None
    assert comum.anos_declarados({"years": []}) is None
    assert comum.anos_declarados(None) is None


def test_anos_eleitorais_juntam_historico_e_votos_por_partido(tmp_path: Path):
    _gravar(tmp_path, "election-history.json", {"years": [2018, 2022]})
    _gravar(tmp_path, "party-votes.json", {"years": [2020, 2024]})
    assert comum.anos_eleitorais_dos_snapshots(tmp_path) == (2018, 2020, 2022, 2024)


def test_snapshots_pendentes_nao_declaram_anos(tmp_path: Path):
    _gravar(tmp_path, "election-history.json", {"status": "pendente"})
    assert comum.anos_eleitorais_dos_snapshots(tmp_path) is None


def test_seed_exige_eleitorado_posterior_as_eleicoes(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(municipios, "anos_eleitorais_dos_snapshots", lambda: (2020, 2024))
    assert municipios._ano_do_eleitorado_valido(2026)
    assert not municipios._ano_do_eleitorado_valido(2024)


def test_seed_com_snapshot_pendente_mantem_2026(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(municipios, "anos_eleitorais_dos_snapshots", lambda: None)
    assert municipios._ano_do_eleitorado_valido(2026)
    assert not municipios._ano_do_eleitorado_valido(2030)


def test_historico_recusa_pleito_de_ano_que_o_snapshot_nao_declara():
    pleito = {"id": "2030-1-1", "electionYear": 2030, "officeCode": 1, "round": 1,
              "stateValidVotes": 10, "municipalityCount": estado.MUNICIPIOS}
    with pytest.raises(SystemExit, match="Pleito inválido"):
        tse._numeros_do_pleito(pleito, set(), (2018, 2022))
    assert tse._numeros_do_pleito(pleito, set(), (2030,))["election_year"] == 2030
