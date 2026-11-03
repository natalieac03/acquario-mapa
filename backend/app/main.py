"""Fábrica do app FastAPI: middlewares, routers e dependência global do PUBLIC_DEMO.

public_demo_gate vale para TODA rota registrada, inclusive as futuras: fora do PUBLIC_DEMO
não faz nada; dentro dele, barra o que não está na allowlist, e rota nova nasce fechada.
AUTH_REQUIRED=false gera aviso alto no log: nesse modo qualquer pessoa com o endereço entra.
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import SQLAlchemyError
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import __version__
from .api.router import api_router
from .api.routes.health import router as health_router
from .config import get_settings
from .database import SessionLocal
from .dependencies import DEMO_EMAIL, garantir_usuario_demo
from .middleware import RequestIdMiddleware, SecurityHeadersMiddleware
from .public_demo import public_demo_gate

logger = logging.getLogger(__name__)


def _criar_usuario_demo() -> None:
    try:
        with SessionLocal() as db:
            garantir_usuario_demo(db)
    except SQLAlchemyError:
        logger.warning(
            "Usuário de demonstração não criado na subida (banco sem tabelas?); "
            "a primeira requisição tenta de novo.",
            exc_info=True,
        )


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    settings.validate_runtime_security()
    if not settings.auth_required:
        logger.warning(
            "AUTH_REQUIRED=false: API aberta sem login, valendo como %s. "
            "Modo de demonstração. Volte para true depois.",
            DEMO_EMAIL,
        )
        _criar_usuario_demo()
    if settings.public_demo:
        logger.warning(
            "PUBLIC_DEMO=true: vitrine pública sem login. Só a allowlist de "
            "app/public_demo.py responde; login, cadastros e escrita devolvem 403."
        )
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=__version__,
        docs_url="/docs" if settings.docs_enabled else None,
        redoc_url=None,
        lifespan=lifespan,
        dependencies=[Depends(public_demo_gate)],
    )
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(RequestIdMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-CSRF-Token", "X-Request-ID"],
        expose_headers=["X-Request-ID"],
    )
    if settings.allowed_host_list and "*" not in settings.allowed_host_list:
        app.add_middleware(
            TrustedHostMiddleware,
            allowed_hosts=settings.allowed_host_list,
        )

    app.include_router(health_router)
    app.include_router(api_router, prefix=settings.api_prefix)
    return app


app = create_app()
