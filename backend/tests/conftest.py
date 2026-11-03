"""Fixtures comuns: banco de teste, cliente HTTP e usuário admin.

Nenhum teste fala com o OpenRouter de verdade: OPENROUTER_API_KEY é zerada antes de importar
o app, para uma chave do shell não ligar o agente nem gastar crédito; quem precisa do agente
usa chave falsa e troca o transporte (test_agent.ligar_agente). O estado em memória do
agente (limites, cache do contrato) é limpo entre testes para não vazar de um para outro.
"""

from __future__ import annotations

import os

os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = "sqlite:///./acqr_test.db"
os.environ["SESSION_SECRET"] = "test-session-secret-with-at-least-32-characters"
os.environ["COOKIE_SECURE"] = "false"
os.environ["ALLOWED_HOSTS"] = "testserver,localhost,127.0.0.1"
os.environ["OPENROUTER_API_KEY"] = ""
# O app vem sem login; os testes de autenticação precisam dele ligado.
os.environ["AUTH_REQUIRED"] = "true"

import pytest
from fastapi.testclient import TestClient

from app.api.routes import agent
from app.database import Base, SessionLocal, engine
from app.main import app
from app.models import User
from app.security import hash_password, login_throttle

ADMIN_EMAIL = "admin@acqr.test"
ADMIN_PASSWORD = "Senha-Forte-2026!"


@pytest.fixture(autouse=True)
def sem_bancos_locais(tmp_path_factory, monkeypatch):
    """Os bancos DuckDB da máquina não entram nos testes: cada um aponta o seu."""
    from app import config

    vazio = tmp_path_factory.mktemp("sem-bancos")
    for campo in list(config.BANCO_PADRAO):
        monkeypatch.setitem(config.BANCO_PADRAO, campo, vazio / f"{campo}.duckdb")


@pytest.fixture(autouse=True)
def reset_database():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    login_throttle._attempts.clear()
    agent.agent_throttle.clear()
    agent.agent_daily_cap.clear()
    agent.limpar_cache_de_ferramentas()
    yield
    Base.metadata.drop_all(engine)


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def admin_user() -> User:
    with SessionLocal() as db:
        user = User(
            email=ADMIN_EMAIL,
            full_name="Administradora do Painel",
            password_hash=hash_password(ADMIN_PASSWORD),
            role="admin",
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        db.expunge(user)
        return user


def login_admin(client: TestClient) -> str:
    response = client.post(
        "/api/v1/auth/login",
        json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
    )
    assert response.status_code == 200
    csrf = client.cookies.get("acqr_csrf")
    assert csrf
    return csrf
