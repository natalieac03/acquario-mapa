"""Configuração da API (pydantic-settings) e travas de produção.

O pydantic-settings só lê variável que o modelo declara: campo novo do .env precisa existir aqui
(TRANSFEREGOV_* inclusive). Sem TRANSFEREGOV_DUCKDB_PATH ou DESASTRES_DUCKDB_PATH, ou com caminho
que não existe, vale o banco em backend/data/warehouse/{emendas,desastres}/. AUTH_REQUIRED e
PUBLIC_DEMO têm par VITE_* no frontend, com o mesmo valor. Padrão: SEM login (AUTH_REQUIRED=false,
ALLOW_OPEN_INSTANCE=true), toda requisição vale como demonstracao@local, "coordinator"; para voltar
a exigir login, defina AUTH_REQUIRED=true (e VITE_AUTH_REQUIRED=true). ALLOW_OPEN_INSTANCE=false
recusa produção aberta. PUBLIC_DEMO é vitrine sem usuário (allowlist em public_demo.py) e não
combina com AUTH_REQUIRED=false em ambiente nenhum. Em produção, segredos exigem 48+ caracteres e
nada de texto de exemplo ("gere_uma" etc.). Agente: chave opcional (sem ela só /agent/chat dá 503);
AGENT_MODEL é o botão de custo e exige tool calling; tetos por pedido, por usuário (por IP no demo)
e diário global em memória.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, ValidationInfo, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app import candidata, estado

# Onde a API procura os bancos DuckDB quando a variável não foi definida.
WAREHOUSE_PADRAO = Path(__file__).resolve().parents[1] / "data" / "warehouse"
_UF = estado.UF.lower()
BANCO_PADRAO = {
    "transferegov_duckdb_path": WAREHOUSE_PADRAO / "emendas" / f"acquario_{_UF}.duckdb",
    "desastres_duckdb_path": WAREHOUSE_PADRAO / "desastres" / f"acquario_desastres_{_UF}.duckdb",
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = f"{candidata.MARCA} API"
    app_env: Literal["development", "test", "production"] = "development"
    api_prefix: str = "/api/v1"
    database_url: str = "sqlite:///./acqr_dev.db"

    transferegov_duckdb_path: Path | None = Field(default=None, validate_default=True)
    transferegov_require_approved: bool = True
    desastres_duckdb_path: Path | None = Field(default=None, validate_default=True)
    desastres_require_approved: bool = True
    session_secret: str = Field(
        default="development-only-change-this-session-secret-32-chars",
        min_length=32,
    )
    session_hours: int = Field(default=8, ge=1, le=168)
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    cookie_domain: str | None = None
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    allowed_hosts: str = "localhost,127.0.0.1,testserver"
    docs_enabled: bool = True
    login_max_attempts: int = Field(default=5, ge=3, le=20)
    login_window_minutes: int = Field(default=15, ge=1, le=120)

    auth_required: bool = False
    allow_open_instance: bool = True

    registration_hmac_key: str | None = None

    public_demo: bool = False
    public_demo_agent_max_requests: int = Field(default=30, ge=1, le=500)
    public_demo_agent_window_minutes: int = Field(default=60, ge=1, le=1440)

    openrouter_api_key: str | None = None
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    agent_model: str = "google/gemini-3.6-flash"
    agent_max_messages: int = Field(default=40, ge=2, le=200)
    agent_max_chars: int = Field(default=60_000, ge=500, le=400_000)
    agent_max_output_tokens: int = Field(default=1024, ge=64, le=8192)
    agent_timeout_seconds: float = Field(default=30.0, ge=1.0, le=120.0)
    agent_max_requests: int = Field(default=20, ge=1, le=500)
    agent_window_minutes: int = Field(default=10, ge=1, le=120)
    agent_daily_max_requests: int = Field(default=500, ge=1, le=100_000)

    @field_validator("transferegov_duckdb_path", "desastres_duckdb_path", mode="before")
    @classmethod
    def banco_padrao_se_ausente(cls, value: object, info: ValidationInfo) -> object:
        padrao = BANCO_PADRAO[info.field_name or ""]
        if value not in (None, "") and Path(str(value)).exists():
            return value
        if padrao.is_file():
            return padrao
        return value or None

    @field_validator("cookie_domain", mode="before")
    @classmethod
    def empty_cookie_domain_is_none(cls, value: object) -> object:
        return None if value == "" else value

    @field_validator("registration_hmac_key", mode="before")
    @classmethod
    def blank_registration_key_is_none(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("openrouter_api_key", mode="before")
    @classmethod
    def blank_api_key_is_none(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("openrouter_base_url")
    @classmethod
    def base_url_must_be_http(cls, value: str) -> str:
        normalized = value.strip().rstrip("/")
        if not normalized.startswith(("http://", "https://")):
            raise ValueError("OPENROUTER_BASE_URL precisa começar com http:// ou https://.")
        return normalized

    @property
    def agent_enabled(self) -> bool:
        return self.openrouter_api_key is not None

    @property
    def cors_origin_list(self) -> list[str]:
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]

    @property
    def allowed_host_list(self) -> list[str]:
        return [item.strip() for item in self.allowed_hosts.split(",") if item.strip()]

    def validate_runtime_security(self) -> None:
        if self.public_demo and not self.auth_required:
            raise RuntimeError(
                "PUBLIC_DEMO=true não combina com AUTH_REQUIRED=false: o segundo "
                "cria um usuário coordinator e abriria cadastros e escrita. "
                "Use só PUBLIC_DEMO=true (com AUTH_REQUIRED=true)."
            )
        if self.app_env != "production":
            return
        if self.database_url.startswith("sqlite"):
            raise RuntimeError("Produção exige PostgreSQL; SQLite é somente local/teste.")
        if not self.auth_required and not self.allow_open_instance:
            raise RuntimeError(
                "AUTH_REQUIRED=false em produção abre cadastros e escrita sem login. "
                "Para vitrine pública use PUBLIC_DEMO=true; para abrir de propósito, "
                "defina também ALLOW_OPEN_INSTANCE=true."
            )
        if segredo_fraco(self.session_secret):
            raise RuntimeError(
                "Defina SESSION_SECRET aleatório com pelo menos 48 caracteres em produção."
            )
        if self.registration_hmac_key is not None and segredo_fraco(
            self.registration_hmac_key
        ):
            raise RuntimeError(
                "Defina REGISTRATION_HMAC_KEY aleatória com pelo menos 48 caracteres "
                "em produção (ou deixe vazia para usar o SESSION_SECRET)."
            )
        if not self.cookie_secure:
            raise RuntimeError("COOKIE_SECURE deve ser true em produção.")
        if self.cookie_samesite == "none" and not self.cookie_secure:
            raise RuntimeError("COOKIE_SAMESITE=none exige COOKIE_SECURE=true.")
        if "*" in self.cors_origin_list:
            raise RuntimeError("CORS_ORIGINS não pode usar '*' com credenciais.")
        if not self.allowed_host_list or "*" in self.allowed_host_list:
            raise RuntimeError(
                "ALLOWED_HOSTS deve listar os hosts públicos em produção; "
                "'*' desliga o TrustedHostMiddleware."
            )


def segredo_fraco(valor: str) -> bool:
    minusculo = valor.casefold()
    return len(valor) < 48 or any(
        marcador in minusculo
        for marcador in ("development", "change", "substitua", "gere_uma", "troque")
    )


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.validate_runtime_security()
    return settings
