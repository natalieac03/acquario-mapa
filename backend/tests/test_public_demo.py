"""PUBLIC_DEMO=true: vitrine pública sem login, por allowlist.

ALLOWLIST_APROVADA é cópia literal e independente da allowlist: mudou lá, quebra aqui, e a
mudança tem de ser feita nos DOIS lugares, de propósito. Toda rota fora dela responde 403
(a varredura pega rota nova); toda entrada dela tem de existir no app (erro de digitação é
inofensivo, falha fechada, mas esconde a rota que deveria abrir). Login não devolve cookie;
sessão anterior à demo não fura nada. O warehouse de teste não tem marts de emendas: as
quatro consultas de emendas são trocadas por vazio, as demais leem o warehouse real.
O limite do agente é por IP (outro IP não herda a cota) e não usa o teto por usuário.
Desligado, tudo volta a exigir login (health nunca exigiu); com AUTH_REQUIRED=false, recusa.
get_settings tem lru_cache: as fixtures limpam o cache a cada troca de ambiente.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest
from conftest import ADMIN_EMAIL, ADMIN_PASSWORD
from fastapi.testclient import TestClient
from test_agent import capturar_payload, contrato_de_tools, ligar_agente, mensagens  # noqa: F401
from test_elections import seed_election_sample
from test_indicators import seed_indicator_sample
from test_registrations import payload, seed_municipalities
from test_spectrum import import_spectrum_registry, seed_spectrum_election_sample
from test_transferegov import warehouse_path  # noqa: F401

from app.api.routes import agent
from app.config import Settings, get_settings
from app.main import app, create_app
from app.public_demo import (
    PUBLIC_DEMO_API_ROUTES,
    PUBLIC_DEMO_ROOT_ROUTES,
    ROTAS_API_LIBERADAS,
    ROTAS_RAIZ_LIBERADAS,
    public_demo_allowlist,
)

API = "/api/v1"

ALLOWLIST_APROVADA = {
    ("GET", "/health/live"),
    ("GET", "/health/ready"),
    ("GET", f"{API}/municipalities"),
    ("GET", f"{API}/municipalities/{{ibge_code}}"),
    ("GET", f"{API}/municipalities/{{ibge_code}}/indicators"),
    ("GET", f"{API}/municipalities/{{ibge_code}}/elections"),
    ("GET", f"{API}/indicators"),
    ("GET", f"{API}/indicators/{{indicator_code}}/municipalities"),
    ("GET", f"{API}/elections"),
    ("GET", f"{API}/elections/{{contest_id}}/candidates/{{tse_candidate_id}}/municipalities"),
    ("GET", f"{API}/spectrum/parties"),
    ("GET", f"{API}/spectrum/contests"),
    ("GET", f"{API}/spectrum/municipalities"),
    ("GET", f"{API}/transferegov/status"),
    ("GET", f"{API}/transferegov/resumo"),
    ("GET", f"{API}/transferegov/metadados"),
    ("GET", f"{API}/transferegov/municipios"),
    ("GET", f"{API}/transferegov/municipios/{{ibge_code}}"),
    ("GET", f"{API}/transferegov/emendas/resumo"),
    ("GET", f"{API}/transferegov/emendas/municipios"),
    ("GET", f"{API}/transferegov/emendas/partidos"),
    ("GET", f"{API}/transferegov/emendas/parlamentares"),
    ("GET", f"{API}/transferegov/propostas"),
    ("GET", f"{API}/transferegov/convenios"),
    ("GET", f"{API}/agent/status"),
    ("POST", f"{API}/agent/chat"),
}


def _definir_modo(monkeypatch: pytest.MonkeyPatch, **env: str) -> None:
    for chave, valor in env.items():
        monkeypatch.setenv(chave, valor)
    get_settings.cache_clear()


@pytest.fixture
def demo(monkeypatch: pytest.MonkeyPatch):
    _definir_modo(monkeypatch, PUBLIC_DEMO="true", AUTH_REQUIRED="true")
    agent.agent_throttle.clear()
    yield
    agent.agent_throttle.clear()
    get_settings.cache_clear()


@pytest.fixture
def demo_desligado(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.delenv("PUBLIC_DEMO", raising=False)
    _definir_modo(monkeypatch, AUTH_REQUIRED="true")
    yield
    get_settings.cache_clear()


def _rotas_do_app() -> set[tuple[str, str]]:
    rotas: set[tuple[str, str]] = set()
    for caminho, metodos in app.openapi()["paths"].items():
        for metodo in metodos:
            rotas.add((metodo.upper(), caminho))
    return rotas


def _preencher(molde: str) -> str:
    return re.sub(r"\{[^}]+\}", "x", molde)


def test_toda_rota_liberada_tem_motivo():
    rotas = [*ROTAS_RAIZ_LIBERADAS, *ROTAS_API_LIBERADAS]
    assert [f"{r.metodo} {r.molde}" for r in rotas if not r.motivo.strip()] == []
    assert len({(r.metodo, r.molde) for r in rotas}) == len(rotas), "rota liberada duplicada"


def test_allowlist_e_exatamente_a_aprovada():
    assert public_demo_allowlist(API) == ALLOWLIST_APROVADA


def test_allowlist_so_tem_get_alem_do_chat():
    escritas = {(m, p) for m, p in ALLOWLIST_APROVADA if m != "GET"}
    assert escritas == {("POST", f"{API}/agent/chat")}


def test_nada_sensivel_entra_na_allowlist():
    proibidos = ("/registrations", "/auth", "/users", "/audit", "/imports")
    for _metodo, caminho in public_demo_allowlist(API):
        assert not any(trecho in caminho for trecho in proibidos), caminho


def test_toda_rota_da_allowlist_existe_no_app():
    assert _rotas_do_app() >= ALLOWLIST_APROVADA


def test_listas_separadas_nao_se_sobrepoem():
    raiz = {p for _m, p in PUBLIC_DEMO_ROOT_ROUTES}
    api = {p for _m, p in PUBLIC_DEMO_API_ROUTES}
    assert raiz.isdisjoint(api)


def test_toda_rota_fora_da_allowlist_responde_403(demo, client: TestClient):
    fechadas = _rotas_do_app() - ALLOWLIST_APROVADA
    assert fechadas, "a varredura precisa ter o que varrer"
    for metodo, molde in sorted(fechadas):
        resposta = client.request(metodo, _preencher(molde), json={})
        assert resposta.status_code == 403, (metodo, molde, resposta.status_code)


@pytest.mark.parametrize(
    "caminho",
    [f"{API}/registrations", f"{API}/registrations/summary"],
)
def test_leitura_de_cadastros_responde_403(demo, client: TestClient, caminho: str):
    seed_municipalities()
    assert client.get(caminho).status_code == 403


def test_escrita_de_cadastros_responde_403(demo, client: TestClient):
    seed_municipalities()
    assert client.post(f"{API}/registrations", json=payload("DEMO-1")).status_code == 403
    assert client.post(f"{API}/registrations/import", json={"items": []}).status_code == 403
    assert client.patch(f"{API}/registrations/x", json={}).status_code == 403


def test_login_responde_403(demo, client: TestClient, admin_user):
    resposta = client.post(
        f"{API}/auth/login",
        json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
    )
    assert resposta.status_code == 403
    assert "acqr_session" not in resposta.cookies


@pytest.mark.parametrize(
    "metodo, caminho",
    [
        ("GET", f"{API}/auth/me"),
        ("POST", f"{API}/auth/logout"),
        ("POST", f"{API}/auth/change-password"),
        ("GET", f"{API}/users"),
        ("POST", f"{API}/users"),
        ("PATCH", f"{API}/users/x"),
        ("GET", f"{API}/audit"),
        ("GET", f"{API}/imports"),
    ],
)
def test_usuario_auth_admin_e_imports_respondem_403(
    demo, client: TestClient, metodo: str, caminho: str
):
    assert client.request(metodo, caminho, json={}).status_code == 403


def test_escrita_fora_do_chat_responde_403(demo, client: TestClient):
    escritas = {(m, p) for m, p in _rotas_do_app() if m in {"POST", "PUT", "PATCH", "DELETE"}}
    escritas.discard(("POST", f"{API}/agent/chat"))
    assert escritas
    for metodo, molde in sorted(escritas):
        assert client.request(metodo, _preencher(molde), json={}).status_code == 403, molde


def test_sessao_valida_nao_fura_a_demo(monkeypatch, client: TestClient, admin_user):
    monkeypatch.delenv("PUBLIC_DEMO", raising=False)
    _definir_modo(monkeypatch, AUTH_REQUIRED="true")
    login = client.post(
        f"{API}/auth/login",
        json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
    )
    assert login.status_code == 200
    assert client.get(f"{API}/users").status_code == 200

    _definir_modo(monkeypatch, PUBLIC_DEMO="true")
    try:
        assert client.get(f"{API}/users").status_code == 403
        assert client.get(f"{API}/registrations").status_code == 403
        assert client.get(f"{API}/auth/me").status_code == 403
    finally:
        get_settings.cache_clear()


def test_demo_nao_cria_usuario_ficticio(demo, client: TestClient):
    from sqlalchemy import select

    from app.database import SessionLocal
    from app.dependencies import DEMO_EMAIL
    from app.models import User

    seed_municipalities()
    assert client.get(f"{API}/municipalities").status_code == 200
    with SessionLocal() as db:
        assert db.scalar(select(User).where(User.email == DEMO_EMAIL)) is None


def test_health_responde_200(demo, client: TestClient):
    assert client.get("/health/live").status_code == 200
    assert client.get("/health/ready").status_code == 200


def test_municipios_e_indicadores_respondem_200_sem_login(demo, client: TestClient):
    seed_indicator_sample()
    lista = client.get(f"{API}/municipalities")
    assert lista.status_code == 200
    ibge = lista.json()["items"][0]["ibge_code"]
    catalogo = client.get(f"{API}/indicators")
    assert catalogo.status_code == 200
    indicador = catalogo.json()[0]["code"]

    for caminho in (
        f"{API}/municipalities/{ibge}",
        f"{API}/municipalities/{ibge}/indicators",
        f"{API}/indicators/{indicador}/municipalities",
    ):
        assert client.get(caminho).status_code == 200, caminho


def test_eleicoes_respondem_200_sem_login(demo, client: TestClient):
    seed_election_sample()
    catalogo = client.get(f"{API}/elections")
    assert catalogo.status_code == 200
    pleito = catalogo.json()[0]
    candidatura = pleito["candidates"][0]["tse_candidate_id"]
    ibge = client.get(f"{API}/municipalities").json()["items"][0]["ibge_code"]

    serie = client.get(
        f"{API}/elections/{pleito['id']}/candidates/{candidatura}/municipalities"
    )
    assert serie.status_code == 200, serie.text
    assert client.get(f"{API}/municipalities/{ibge}/elections").status_code == 200


def test_espectro_responde_200_sem_login(demo, client: TestClient):
    import_spectrum_registry()
    seed_spectrum_election_sample()
    assert client.get(f"{API}/spectrum/parties").status_code == 200
    pleitos = client.get(f"{API}/spectrum/contests")
    assert pleitos.status_code == 200
    pleito = pleitos.json()[0]["contest_id"]
    serie = client.get(f"{API}/spectrum/municipalities", params={"contest_id": pleito})
    assert serie.status_code == 200, serie.text


def test_transferegov_responde_200_sem_login(
    demo, monkeypatch: pytest.MonkeyPatch, warehouse_path: Path  # noqa: F811
):
    from app.transferegov import TransferegovWarehouse

    _definir_modo(
        monkeypatch,
        TRANSFEREGOV_DUCKDB_PATH=str(warehouse_path),
        TRANSFEREGOV_REQUIRE_APPROVED="true",
    )
    pagina_vazia = {"items": [], "total": 0, "offset": 0, "limit": 50}
    monkeypatch.setattr(TransferegovWarehouse, "emendas_resumo", lambda self, **_: {})
    monkeypatch.setattr(TransferegovWarehouse, "emendas_partidos", lambda self, **_: [])
    monkeypatch.setattr(
        TransferegovWarehouse, "emendas_municipios", lambda self, **_: pagina_vazia
    )
    monkeypatch.setattr(
        TransferegovWarehouse, "emendas_parlamentares", lambda self, **_: pagina_vazia
    )
    with TestClient(create_app()) as cliente:
        municipios = cliente.get(f"{API}/transferegov/municipios")
        assert municipios.status_code == 200, municipios.text
        ibge = municipios.json()["items"][0]["cod_municipio_ibge"]
        for caminho in (
            "status",
            "resumo",
            "metadados",
            f"municipios/{ibge}",
            "emendas/resumo",
            "emendas/municipios",
            "emendas/partidos",
            "emendas/parlamentares",
            "propostas",
            "convenios",
        ):
            resposta = cliente.get(f"{API}/transferegov/{caminho}")
            assert resposta.status_code == 200, (caminho, resposta.text)


def test_agente_responde_200_sem_login(
    demo,
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    contrato_de_tools: Path,  # noqa: F811
):
    ligar_agente(monkeypatch)
    capturar_payload(monkeypatch)
    assert client.get(f"{API}/agent/status").status_code == 200
    assert client.post(f"{API}/agent/chat", json=mensagens()).status_code == 200


def test_limite_do_agente_dispara_na_cota_por_ip_e_nao_e_global(
    demo, monkeypatch: pytest.MonkeyPatch, contrato_de_tools: Path  # noqa: F811
):
    ligar_agente(
        monkeypatch,
        public_demo_agent_max_requests=2,
        public_demo_agent_window_minutes=60,
    )
    capturar_payload(monkeypatch)

    visitante_a = TestClient(app, client=("203.0.113.10", 50000))
    visitante_b = TestClient(app, client=("203.0.113.20", 50000))

    assert visitante_a.post(f"{API}/agent/chat", json=mensagens()).status_code == 200
    assert visitante_a.post(f"{API}/agent/chat", json=mensagens()).status_code == 200
    excedente = visitante_a.post(f"{API}/agent/chat", json=mensagens())
    assert excedente.status_code == 429
    assert excedente.headers["Retry-After"] == str(60 * 60)

    assert visitante_b.post(f"{API}/agent/chat", json=mensagens()).status_code == 200


def test_limite_do_demo_nao_usa_o_teto_por_usuario(
    demo, monkeypatch: pytest.MonkeyPatch, contrato_de_tools: Path  # noqa: F811
):
    ligar_agente(monkeypatch, agent_max_requests=1, public_demo_agent_max_requests=3)
    capturar_payload(monkeypatch)
    visitante = TestClient(app, client=("203.0.113.30", 50000))
    for _ in range(3):
        assert visitante.post(f"{API}/agent/chat", json=mensagens()).status_code == 200
    assert visitante.post(f"{API}/agent/chat", json=mensagens()).status_code == 429


def test_desligado_toda_rota_da_allowlist_volta_a_exigir_login(
    demo_desligado, client: TestClient
):
    for metodo, molde in sorted(ALLOWLIST_APROVADA):
        if molde.startswith("/health/"):
            continue
        resposta = client.request(metodo, _preencher(molde), json=mensagens())
        assert resposta.status_code == 401, (metodo, molde, resposta.status_code)


def test_desligado_cadastros_exigem_login(demo_desligado, client: TestClient):
    assert client.get(f"{API}/registrations").status_code == 401
    assert client.post(f"{API}/registrations", json=payload("X")).status_code == 401


def test_public_demo_com_auth_required_false_e_recusado():
    configuracao = Settings(public_demo=True, auth_required=False)
    with pytest.raises(RuntimeError, match="PUBLIC_DEMO"):
        configuracao.validate_runtime_security()


def test_public_demo_com_auth_required_false_nao_sobe(monkeypatch: pytest.MonkeyPatch):
    _definir_modo(monkeypatch, PUBLIC_DEMO="true", AUTH_REQUIRED="false")
    try:
        with pytest.raises(RuntimeError, match="PUBLIC_DEMO"):
            create_app()
    finally:
        get_settings.cache_clear()
