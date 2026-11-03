"""Travas de produção do Settings e os modelos .env*.example.

O .env.production.example nasce seguro: copiado sem preencher, não sobe (falta o segredo e
depois a chave do HMAC); preenchidas as duas, é uma produção válida. O texto de exemplo
passa no tamanho mínimo do campo e carrega o marcador que a produção recusa, sem caso
especial no Settings; fora de produção, o .env.example copiado não derruba o ambiente.
Segredo de 32 caracteres passa no Pydantic e cai na régua de 48 da produção.
"""

from __future__ import annotations

import pytest

from app.config import Settings

PRODUCTION_BASE = {
    "app_env": "production",
    "database_url": "postgresql://acqr:senha@db:5432/acqr",
    "session_secret": "f3a9c1e07b5d4a628e0c9b71d5f4a2c8e6b0d371a94f5c2e",
    "cookie_secure": True,
    "cookie_samesite": "lax",
    "cors_origins": "",
    "allowed_hosts": "painel.exemplo.org",
    "docs_enabled": False,
}


def build(**overrides: object) -> Settings:
    return Settings(**{**PRODUCTION_BASE, **overrides})  # type: ignore[arg-type]


def test_producao_valida_com_configuracao_completa() -> None:
    build().validate_runtime_security()


def test_producao_recusa_sqlite() -> None:
    with pytest.raises(RuntimeError, match="PostgreSQL"):
        build(database_url="sqlite:///./acqr.db").validate_runtime_security()


@pytest.mark.parametrize(
    "secret",
    [
        "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6",
        "development-only-change-this-session-secret-32-chars",
        "SUBSTITUA_POR_UMA_CHAVE_ALEATORIA_DE_48_OU_MAIS_CARACTERES",
    ],
)
def test_producao_recusa_segredo_fraco(secret: str) -> None:
    with pytest.raises(RuntimeError, match="SESSION_SECRET"):
        build(session_secret=secret).validate_runtime_security()


def test_producao_recusa_cookie_inseguro() -> None:
    with pytest.raises(RuntimeError, match="COOKIE_SECURE"):
        build(cookie_secure=False).validate_runtime_security()


def test_producao_recusa_cors_curinga() -> None:
    with pytest.raises(RuntimeError, match="CORS_ORIGINS"):
        build(cors_origins="*").validate_runtime_security()


def test_producao_recusa_allowed_hosts_curinga() -> None:
    with pytest.raises(RuntimeError, match="ALLOWED_HOSTS"):
        build(allowed_hosts="*").validate_runtime_security()


def test_producao_recusa_allowed_hosts_vazio() -> None:
    with pytest.raises(RuntimeError, match="ALLOWED_HOSTS"):
        build(allowed_hosts="").validate_runtime_security()


def test_desenvolvimento_nao_aplica_as_recusas() -> None:
    Settings(app_env="development", allowed_hosts="*").validate_runtime_security()


from pathlib import Path  # noqa: E402

EXEMPLO_PRODUCAO = Path(__file__).parents[2] / ".env.production.example"


def _ler_exemplo() -> dict[str, str]:
    valores: dict[str, str] = {}
    for linha in EXEMPLO_PRODUCAO.read_text(encoding="utf-8").splitlines():
        linha = linha.strip()
        if not linha or linha.startswith("#") or "=" not in linha:
            continue
        chave, valor = linha.split("=", 1)
        valores[chave] = valor
    return valores


def test_exemplo_de_producao_traz_os_valores_seguros() -> None:
    valores = _ler_exemplo()
    esperados = {
        "APP_ENV": "production",
        "AUTH_REQUIRED": "false",
        "ALLOW_OPEN_INSTANCE": "true",
        "VITE_AUTH_REQUIRED": "false",
        "PUBLIC_DEMO": "false",
        "VITE_PUBLIC_DEMO": "false",
        "COOKIE_SECURE": "true",
        "DOCS_ENABLED": "false",
        "VITE_REGISTRATIONS_MODE": "api",
        "CORS_ORIGINS": "",
    }
    for chave, valor in esperados.items():
        assert valores.get(chave) == valor, f"{chave}={valores.get(chave)!r}"


def test_exemplo_de_producao_copiado_sem_preencher_nao_sobe() -> None:
    valores = _ler_exemplo()
    configuracao = {
        "app_env": valores["APP_ENV"],
        "database_url": "postgresql://acqr:senha@db:5432/acqr",
        "session_secret": valores["SESSION_SECRET"],
        "cookie_secure": valores["COOKIE_SECURE"] == "true",
        "cookie_samesite": valores["COOKIE_SAMESITE"],
        "cors_origins": valores["CORS_ORIGINS"],
        "allowed_hosts": valores["SITE_HOST"],
        "docs_enabled": valores["DOCS_ENABLED"] == "true",
        "auth_required": valores["AUTH_REQUIRED"] == "true",
    }
    with pytest.raises(RuntimeError, match="SESSION_SECRET"):
        Settings(**configuracao).validate_runtime_security()
    configuracao["session_secret"] = "f3a9c1e07b5d4a628e0c9b71d5f4a2c8e6b0d371a94f5c2e"
    configuracao["registration_hmac_key"] = valores["REGISTRATION_HMAC_KEY"]
    with pytest.raises(RuntimeError, match="REGISTRATION_HMAC_KEY"):
        Settings(**configuracao).validate_runtime_security()
    configuracao["registration_hmac_key"] = "0d6b2f9a4c8e1735b0a9d4f6c2e8173a5b9d0f4c6e2a8173"
    Settings(**configuracao).validate_runtime_security()


EXEMPLO = "gere_uma_chave_com_openssl_rand_hex_32"


def test_os_exemplos_usam_o_mesmo_texto_reconhecido() -> None:
    valores = _ler_exemplo()
    assert valores["SESSION_SECRET"] == EXEMPLO
    assert valores["REGISTRATION_HMAC_KEY"] == EXEMPLO
    assert len(EXEMPLO) >= 32
    raiz = EXEMPLO_PRODUCAO.parent
    for exemplo in (raiz / ".env.example", raiz / "backend" / ".env.example"):
        assert f"SESSION_SECRET={EXEMPLO}" in exemplo.read_text(encoding="utf-8").splitlines()


def test_texto_de_exemplo_funciona_fora_de_producao() -> None:
    for ambiente in ("development", "test"):
        settings = Settings(  # type: ignore[call-arg]
            app_env=ambiente, session_secret=EXEMPLO, registration_hmac_key=EXEMPLO
        )
        settings.validate_runtime_security()
        assert settings.session_secret == EXEMPLO


@pytest.mark.parametrize("campo", ["session_secret", "registration_hmac_key"])
def test_producao_recusa_o_texto_de_exemplo(campo: str) -> None:
    with pytest.raises(RuntimeError, match=campo.upper()):
        build(**{campo: EXEMPLO}).validate_runtime_security()
