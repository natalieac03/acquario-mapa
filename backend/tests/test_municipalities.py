"""Listagem, busca sem acento e com curingas literais e detalhe de municípios."""

from __future__ import annotations

from conftest import login_admin
from fastapi.testclient import TestClient

from app.database import SessionLocal
from app.models import ImportRun, Municipality, User


def test_municipality_listing_search_and_detail(client: TestClient, admin_user: User):
    with SessionLocal() as db:
        db.add_all(
            [
                Municipality(
                    ibge_code="5208707",
                    tse_code="93734",
                    name="Goiânia",
                    uf="GO",
                    electorate_2026=1_061_485,
                    state_rank=1,
                ),
                Municipality(
                    ibge_code="5201108",
                    tse_code="92215",
                    name="Anápolis",
                    uf="GO",
                    electorate_2026=252_875,
                    state_rank=3,
                ),
            ]
        )
        db.add(
            ImportRun(
                source="tse_electorate_2026",
                status="succeeded",
                row_count=246,
                checksum_sha256="a" * 64,
            )
        )
        db.commit()

    login_admin(client)
    response = client.get("/api/v1/municipalities?q=goi&limit=10")
    assert response.status_code == 200
    assert response.json()["total"] == 1
    assert response.json()["items"][0]["name"] == "Goiânia"

    detail = client.get("/api/v1/municipalities/5208707")
    assert detail.status_code == 200
    assert detail.json()["electorate_2026"] == 1_061_485
    assert client.get("/api/v1/municipalities/9999999").status_code == 404

    imports = client.get("/api/v1/imports")
    assert imports.status_code == 200
    assert imports.json()[0]["row_count"] == 246


def _municipios_de_teste() -> None:
    with SessionLocal() as db:
        db.add_all(
            [
                Municipality(
                    ibge_code="5208707", tse_code="93734", name="Goiânia", uf="GO",
                    electorate_2026=1_061_485, state_rank=1,
                ),
                Municipality(
                    ibge_code="5201108", tse_code="92215", name="Anápolis", uf="GO",
                    electorate_2026=252_875, state_rank=3,
                ),
                Municipality(
                    ibge_code="5205109", tse_code="92770", name="Corumbá de Goiás", uf="GO",
                    electorate_2026=9_000, state_rank=150,
                ),
            ]
        )
        db.commit()


def test_busca_ignora_acento_e_caixa(client: TestClient, admin_user: User):
    _municipios_de_teste()
    login_admin(client)
    for termo in ("goiania", "GOIÂNIA", "goiânia", "  Goiania "):
        corpo = client.get("/api/v1/municipalities", params={"q": termo}).json()
        assert [item["ibge_code"] for item in corpo["items"]] == ["5208707"], termo
    corpo = client.get("/api/v1/municipalities", params={"q": "goia"}).json()
    assert {item["ibge_code"] for item in corpo["items"]} == {"5208707", "5205109"}


def test_porcento_e_sublinhado_nao_viram_curinga(client: TestClient, admin_user: User):
    _municipios_de_teste()
    login_admin(client)
    for termo in ("100%", "%", "_", "a_o"):
        corpo = client.get("/api/v1/municipalities", params={"q": termo}).json()
        assert corpo["total"] == 0, termo


def test_name_search_acompanha_o_nome():
    municipio = Municipality(ibge_code="5208707", name="Goiânia")
    assert municipio.name_search == "goiania"
    municipio.name = "São João d'Aliança"
    assert municipio.name_search == "sao joao d'alianca"
