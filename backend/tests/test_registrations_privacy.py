"""Privacidade dos cadastros: quem lê o quê, o que fica registrado, o que some.

Listagem individual só admin/coordinator, auditada e com teto. Resumo agregado com
k-anonimato por município e cluster: abaixo do limiar a contagem some e o cluster não
aparece; "recent" é sempre a janela de 30 dias, independente do filtro. Expurgo por
retenção: saem vencidos e revogados antigos, ficam ativos e revogados recentes. Produção
e chave do HMAC: sem chave própria o hash continua o do SESSION_SECRET, porque as bases
já gravadas usaram ele e a deduplicação delas quebraria.
"""

from __future__ import annotations

from argparse import Namespace
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from conftest import login_admin
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from test_registrations import seed_municipalities

from app.api.routes.registrations import MAX_LIST_LIMIT, PRIVACY_THRESHOLD
from app.cli import REVOKED_RETENTION_DAYS, purge_registrations
from app.config import Settings, get_settings
from app.database import SessionLocal
from app.models import AuditLog, CampaignRegistration, User
from app.security import hash_password, hash_registration_reference, hash_secret

GOIANIA = "5208707"
ANAPOLIS = "5201108"
SENHA = "Senha-Forte-2026!"


def login_as(client: TestClient, role: str) -> None:
    email = f"{role}@acqr.test"
    with SessionLocal() as db:
        db.add(User(email=email, full_name=role, password_hash=hash_password(SENHA), role=role))
        db.commit()
    resposta = client.post("/api/v1/auth/login", json={"email": email, "password": SENHA})
    assert resposta.status_code == 200


@dataclass(frozen=True)
class Lote:
    municipio: str = GOIANIA
    bairro: str = "Setor Central"
    cep: str = "74003"
    source: str = "field"
    status: str = "pending"
    criado_ha_dias: int = 1
    retencao: date | None = None
    revogado_ha_dias: int | None = None
    com_coordenada: bool = True


def inserir(quantidade: int, **opcoes: Any) -> None:
    lote = Lote(**opcoes)
    agora = datetime.now(UTC)
    with SessionLocal() as db:
        for _ in range(quantidade):
            db.add(
                CampaignRegistration(
                    municipality_ibge_code=lote.municipio,
                    cep_prefix=lote.cep,
                    neighborhood=lote.bairro,
                    latitude=-16.687 if lote.com_coordenada else None,
                    longitude=-49.265 if lote.com_coordenada else None,
                    geocode_precision="cep_centroid",
                    source=lote.source,
                    follow_up_status=(
                        "revoked" if lote.revogado_ha_dias is not None else lote.status
                    ),
                    consent_at=agora,
                    consent_channel="ficha_de_campo",
                    consent_version="v1",
                    retention_until=lote.retencao or (date.today() + timedelta(days=365)),
                    data_origin="manual",
                    created_at=agora - timedelta(days=lote.criado_ha_dias),
                    revoked_at=(
                        agora - timedelta(days=lote.revogado_ha_dias)
                        if lote.revogado_ha_dias is not None
                        else None
                    ),
                )
            )
        db.commit()


@pytest.mark.parametrize("role", ["analyst", "field"])
def test_listagem_individual_recusa_analyst_e_field(client: TestClient, role: str):
    seed_municipalities()
    inserir(5)
    login_as(client, role)
    assert client.get("/api/v1/registrations").status_code == 403


@pytest.mark.parametrize("role", ["analyst", "field"])
def test_analyst_e_field_continuam_vendo_o_resumo_agregado(client: TestClient, role: str):
    seed_municipalities()
    inserir(5)
    login_as(client, role)
    assert client.get("/api/v1/registrations/summary").status_code == 200


def test_coordinator_lista_e_a_leitura_fica_na_auditoria(client: TestClient):
    seed_municipalities()
    inserir(6)
    inserir(2, municipio=ANAPOLIS, cep="75110", bairro="Jundiaí")
    login_as(client, "coordinator")

    resposta = client.get(
        "/api/v1/registrations",
        params={"municipality_ibge_code": GOIANIA, "limit": 4},
    )
    assert resposta.status_code == 200
    assert len(resposta.json()["items"]) == 4
    assert resposta.json()["total"] == 6

    with SessionLocal() as db:
        registros = db.scalars(
            select(AuditLog).where(AuditLog.action == "registration.list_viewed")
        ).all()
    assert len(registros) == 1
    metadados = registros[0].metadata_json
    assert metadados["returned_count"] == 4
    assert metadados["total"] == 6
    assert metadados["filters"]["municipality_ibge_code"] == GOIANIA
    assert metadados["filters"]["limit"] == 4
    assert registros[0].user_id is not None


def test_listagem_recusa_limite_acima_do_teto(client: TestClient, admin_user: User):
    seed_municipalities()
    login_admin(client)
    assert client.get("/api/v1/registrations", params={"limit": MAX_LIST_LIMIT}).status_code == 200
    resposta = client.get("/api/v1/registrations", params={"limit": MAX_LIST_LIMIT + 1})
    assert resposta.status_code == 422


def test_resumo_suprime_municipio_abaixo_do_limiar(client: TestClient, admin_user: User):
    seed_municipalities()
    inserir(PRIVACY_THRESHOLD + 2)
    inserir(PRIVACY_THRESHOLD - 1, municipio=ANAPOLIS, cep="75110", bairro="Jundiaí")
    login_admin(client)

    corpo = client.get("/api/v1/registrations/summary").json()
    por_codigo = {item["municipality_ibge_code"]: item for item in corpo["municipalities"]}

    assert por_codigo[GOIANIA]["count"] == PRIVACY_THRESHOLD + 2
    assert por_codigo[ANAPOLIS]["count"] is None
    assert por_codigo[ANAPOLIS]["recent_count"] is None
    assert por_codigo[ANAPOLIS]["pending_count"] is None
    assert corpo["suppressed_municipality_count"] == 1
    assert corpo["privacy_threshold"] == PRIVACY_THRESHOLD
    assert [c["municipality_ibge_code"] for c in corpo["clusters"]] == [GOIANIA]
    assert corpo["suppressed_cluster_count"] == 1


def test_resumo_nunca_devolve_campo_de_registro_individual(client: TestClient, admin_user: User):
    seed_municipalities()
    inserir(PRIVACY_THRESHOLD)
    login_admin(client)
    corpo = client.get("/api/v1/registrations/summary").json()
    texto = str(corpo)
    for campo in ("'id'", "consent_at", "external_reference", "created_by", "retention_until"):
        assert campo not in texto, campo


def test_resumo_conta_por_status_e_fonte_com_o_mesmo_limiar(
    client: TestClient, admin_user: User
):
    seed_municipalities()
    inserir(6, status="pending", source="field")
    inserir(5, status="contacted", source="event")
    inserir(2, status="completed", source="digital")
    login_admin(client)
    corpo = client.get("/api/v1/registrations/summary").json()
    assert corpo["by_status"] == {"pending": 6, "contacted": 5, "completed": None}
    assert corpo["by_source"] == {"field": 6, "event": 5, "digital": None}
    assert corpo["total_active"] == 13


def test_resumo_aplica_os_filtros_do_painel(client: TestClient, admin_user: User):
    seed_municipalities()
    inserir(5, source="field", criado_ha_dias=10)
    inserir(5, source="event", criado_ha_dias=60)
    inserir(5, source="event", criado_ha_dias=200)
    login_admin(client)

    def total(**params):
        return client.get("/api/v1/registrations/summary", params=params).json()["total_active"]

    assert total() == 15
    assert total(window="30") == 5
    assert total(window="90") == 10
    assert total(sources=["event"]) == 10
    assert total(sources=["event"], window="90") == 5
    assert total(statuses=["contacted"]) == 0
    goiania = client.get("/api/v1/registrations/summary").json()["municipalities"][0]
    assert goiania["recent_count"] == 5


def test_resumo_ignora_revogado_e_vencido(client: TestClient, admin_user: User):
    seed_municipalities()
    inserir(5)
    inserir(3, revogado_ha_dias=1)
    inserir(3, retencao=date.today() - timedelta(days=1))
    login_admin(client)
    assert client.get("/api/v1/registrations/summary").json()["total_active"] == 5


def test_resumo_recusa_status_revogado_no_filtro(client: TestClient, admin_user: User):
    seed_municipalities()
    login_admin(client)
    resposta = client.get("/api/v1/registrations/summary", params={"statuses": ["revoked"]})
    assert resposta.status_code == 422


def _contar() -> int:
    with SessionLocal() as db:
        return int(db.scalar(select(func.count()).select_from(CampaignRegistration)) or 0)


def _cenario_de_expurgo() -> None:
    seed_municipalities()
    inserir(4)
    inserir(2, retencao=date.today() - timedelta(days=1))
    inserir(3, revogado_ha_dias=REVOKED_RETENTION_DAYS + 5)
    inserir(1, revogado_ha_dias=2)


def test_purge_dry_run_so_conta(capsys):
    _cenario_de_expurgo()
    purge_registrations(Namespace(dry_run=True))
    assert _contar() == 10
    assert "Seriam apagados 5" in capsys.readouterr().out
    with SessionLocal() as db:
        assert db.scalar(select(AuditLog)) is None


def test_purge_apaga_vencidos_e_revogados_antigos_e_audita():
    _cenario_de_expurgo()
    purge_registrations(Namespace(dry_run=False))
    assert _contar() == 5
    with SessionLocal() as db:
        auditoria = db.scalar(
            select(AuditLog).where(AuditLog.action == "system.registrations_purged")
        )
        restantes = db.scalars(select(CampaignRegistration)).all()
    assert auditoria is not None
    assert auditoria.metadata_json["deleted_count"] == 5
    assert auditoria.metadata_json["expired_count"] == 2
    assert auditoria.metadata_json["revoked_count"] == 3
    assert sum(r.revoked_at is not None for r in restantes) == 1


PRODUCAO = {
    "app_env": "production",
    "database_url": "postgresql://acqr:senha@db:5432/acqr",
    "session_secret": "f3a9c1e07b5d4a628e0c9b71d5f4a2c8e6b0d371a94f5c2e",
    "cookie_secure": True,
    "cors_origins": "",
    "allowed_hosts": "painel.exemplo.org",
}


def test_producao_recusa_aberta_quando_allow_open_instance_desligado():
    with pytest.raises(RuntimeError, match="ALLOW_OPEN_INSTANCE"):
        Settings(
            **PRODUCAO, auth_required=False, allow_open_instance=False
        ).validate_runtime_security()


def test_producao_sobe_aberta_por_padrao():
    Settings(**PRODUCAO, auth_required=False).validate_runtime_security()


def test_fora_de_producao_auth_required_false_continua_valendo():
    Settings(app_env="development", auth_required=False).validate_runtime_security()


@pytest.mark.parametrize("chave", ["curta-demais", "gere_uma_chave_" + "x" * 40])
def test_producao_recusa_chave_de_cadastro_fraca(chave: str):
    with pytest.raises(RuntimeError, match="REGISTRATION_HMAC_KEY"):
        Settings(**PRODUCAO, registration_hmac_key=chave).validate_runtime_security()


def test_sem_chave_propria_o_hash_e_o_mesmo_de_antes(monkeypatch):
    monkeypatch.delenv("REGISTRATION_HMAC_KEY", raising=False)
    get_settings.cache_clear()
    try:
        assert hash_registration_reference("crm-1") == hash_secret("crm-1")
    finally:
        get_settings.cache_clear()


def test_com_chave_propria_o_hash_independe_do_segredo_de_sessao(monkeypatch):
    monkeypatch.setenv("REGISTRATION_HMAC_KEY", "k" * 64)
    get_settings.cache_clear()
    try:
        com_chave = hash_registration_reference("crm-1")
        assert com_chave != hash_secret("crm-1")
        monkeypatch.setenv("SESSION_SECRET", "outro-segredo-de-sessao-com-mais-de-32-caracteres")
        get_settings.cache_clear()
        assert hash_registration_reference("crm-1") == com_chave
    finally:
        get_settings.cache_clear()
