"""AUTH_REQUIRED=false com requisições simultâneas: um só usuário de demonstração, nenhum 500.

Antes, as primeiras requisições disputavam a criação de demonstracao@local e a que perdia
respondia 500 (UNIQUE). Agora o lifespan cria o usuário na subida e _demo_context, se o
INSERT colidir (banco limpo com a API no ar), desfaz e relê. Dois cenários, 10 requisições
paralelas cada: banco vazio na subida (o usuário já existe antes da primeira requisição), e
usuário apagado com a API no ar, com uma barreira no Session.add para as 10 lerem "não
existe" antes de qualquer INSERT: 9 colidem de propósito.
"""

from __future__ import annotations

import threading
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import SessionLocal
from app.dependencies import DEMO_EMAIL
from app.main import app
from app.models import User

PARALELAS = 10


@pytest.fixture
def sem_login(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("AUTH_REQUIRED", "false")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _usuarios_demo() -> int:
    with SessionLocal() as db:
        consulta = select(func.count()).select_from(User).where(User.email == DEMO_EMAIL)
        return int(db.scalar(consulta))


def _disparar(cliente: TestClient) -> list[int]:
    with ThreadPoolExecutor(max_workers=PARALELAS) as executor:
        respostas = list(
            executor.map(lambda _: cliente.get("/api/v1/municipalities"), range(PARALELAS))
        )
    return [resposta.status_code for resposta in respostas]


def test_banco_vazio_dez_requisicoes_simultaneas(sem_login):
    assert _usuarios_demo() == 0
    with TestClient(app) as cliente:
        assert _usuarios_demo() == 1
        assert _disparar(cliente) == [200] * PARALELAS
    assert _usuarios_demo() == 1


def test_usuario_apagado_com_a_api_no_ar(sem_login, monkeypatch: pytest.MonkeyPatch):
    barreira = threading.Barrier(PARALELAS)
    add_original = Session.add

    def add_sincronizado(self: Session, objeto: object, *args: object, **kwargs: object) -> None:
        if isinstance(objeto, User) and objeto.email == DEMO_EMAIL:
            barreira.wait(timeout=10)
        add_original(self, objeto, *args, **kwargs)

    with TestClient(app) as cliente:
        with SessionLocal() as db:
            db.execute(delete(User).where(User.email == DEMO_EMAIL))
            db.commit()
        assert _usuarios_demo() == 0
        monkeypatch.setattr(Session, "add", add_sincronizado)
        assert _disparar(cliente) == [200] * PARALELAS
    assert _usuarios_demo() == 1
