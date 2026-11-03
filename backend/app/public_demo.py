"""PUBLIC_DEMO=true: vitrine pública, sem login, só com dado oficial.

Diferente do AUTH_REQUIRED=false, não existe usuário. A regra é uma allowlist de (método,
molde da rota): fora dela, 403, inclusive rota nova (allowlist falha fechada). Cada linha é
decisão consciente, e test_public_demo.py compara a lista com uma cópia literal. A única
escrita liberada é o agente, com limite por IP. Compara-se o MOLDE que o FastAPI casou e a
URL concreta tem de ser EXATAMENTE esse molde preenchido: sem truque de barra dupla,
codificação ou prefixo. O sufixo aceito cobre route.path relativo (FastAPI 0.14x) e completo.
Duas camadas: public_demo_gate (dependência global, garante o 403) e get_reader_context (nas
leituras liberadas, devolve None no demo; usada por engano em rota sensível, a camada 1
barra). client_ip usa o IP que o uvicorn resolveu (--proxy-headers, FORWARDED_ALLOW_IPS,
Caddy à frente): ler X-Forwarded-For à mão deixaria o cliente escolher o próprio IP.
"""

from __future__ import annotations

from typing import Annotated, NamedTuple

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from .config import get_settings
from .database import get_db
from .dependencies import AuthContext, get_auth_context


class RotaLiberada(NamedTuple):
    metodo: str
    molde: str
    motivo: str


_IBGE = "Indicador oficial do IBGE, agregado por município: dado público."
_TSE = "Resultado oficial do TSE agregado por município ou pleito: dado público."
_TRANSFEREGOV = "Warehouse Transferegov somente leitura: emendas e convênios públicos agregados."

ROTAS_RAIZ_LIBERADAS: tuple[RotaLiberada, ...] = (
    RotaLiberada("GET", "/health/live", "Saúde do processo para o orquestrador; não lê dado."),
    RotaLiberada("GET", "/health/ready", "Prontidão do banco para o orquestrador; não lê dado."),
)

ROTAS_API_LIBERADAS: tuple[RotaLiberada, ...] = (
    RotaLiberada("GET", "/municipalities", _IBGE),
    RotaLiberada("GET", "/municipalities/{ibge_code}", _IBGE),
    RotaLiberada("GET", "/municipalities/{ibge_code}/indicators", _IBGE),
    RotaLiberada("GET", "/indicators", _IBGE),
    RotaLiberada("GET", "/indicators/{indicator_code}/municipalities", _IBGE),
    RotaLiberada("GET", "/elections", _TSE),
    RotaLiberada(
        "GET", "/elections/{contest_id}/candidates/{tse_candidate_id}/municipalities", _TSE
    ),
    RotaLiberada("GET", "/municipalities/{ibge_code}/elections", _TSE),
    RotaLiberada("GET", "/spectrum/parties", _TSE),
    RotaLiberada("GET", "/spectrum/contests", _TSE),
    RotaLiberada("GET", "/spectrum/municipalities", _TSE),
    RotaLiberada("GET", "/transferegov/status", _TRANSFEREGOV),
    RotaLiberada("GET", "/transferegov/resumo", _TRANSFEREGOV),
    RotaLiberada("GET", "/transferegov/metadados", _TRANSFEREGOV),
    RotaLiberada("GET", "/transferegov/municipios", _TRANSFEREGOV),
    RotaLiberada("GET", "/transferegov/municipios/{ibge_code}", _TRANSFEREGOV),
    RotaLiberada("GET", "/transferegov/emendas/resumo", _TRANSFEREGOV),
    RotaLiberada("GET", "/transferegov/emendas/municipios", _TRANSFEREGOV),
    RotaLiberada("GET", "/transferegov/emendas/partidos", _TRANSFEREGOV),
    RotaLiberada("GET", "/transferegov/emendas/parlamentares", _TRANSFEREGOV),
    RotaLiberada("GET", "/transferegov/propostas", _TRANSFEREGOV),
    RotaLiberada("GET", "/transferegov/convenios", _TRANSFEREGOV),
    RotaLiberada("GET", "/agent/status", "Diz se o agente está ligado; não lê dado."),
    RotaLiberada(
        "POST",
        "/agent/chat",
        "A única escrita liberada: o agente só consulta as mesmas tools de dado público, "
        "com limite por IP (agent.py).",
    ),
)

PUBLIC_DEMO_ROOT_ROUTES: frozenset[tuple[str, str]] = frozenset(
    (rota.metodo, rota.molde) for rota in ROTAS_RAIZ_LIBERADAS
)
PUBLIC_DEMO_API_ROUTES: frozenset[tuple[str, str]] = frozenset(
    (rota.metodo, rota.molde) for rota in ROTAS_API_LIBERADAS
)

BLOCKED_DETAIL = "Indisponível na demonstração pública."


def public_demo_allowlist(api_prefix: str) -> frozenset[tuple[str, str]]:
    prefix = api_prefix.rstrip("/")
    return PUBLIC_DEMO_ROOT_ROUTES | frozenset(
        (method, f"{prefix}{path}") for method, path in PUBLIC_DEMO_API_ROUTES
    )


def is_allowed(request: Request, api_prefix: str) -> bool:
    route = request.scope.get("route")
    route_template = getattr(route, "path", None)
    if not isinstance(route_template, str) or not route_template:
        return False
    method = request.method.upper()
    concrete_path = request.scope.get("path")
    params = request.scope.get("path_params") or {}
    for allowed_method, full_template in public_demo_allowlist(api_prefix):
        if allowed_method != method or not full_template.endswith(route_template):
            continue
        try:
            expected = full_template.format(**params)
        except (KeyError, IndexError):
            continue
        if expected == concrete_path:
            return True
    return False


def public_demo_gate(request: Request) -> None:
    settings = get_settings()
    if not settings.public_demo:
        return
    if not is_allowed(request, settings.api_prefix):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=BLOCKED_DETAIL)


def get_reader_context(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
) -> AuthContext | None:
    if get_settings().public_demo:
        return None
    return get_auth_context(request, db)


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "desconhecido"
