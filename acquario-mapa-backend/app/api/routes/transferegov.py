from __future__ import annotations

import logging
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from ...config import Settings, get_settings
from ...dependencies import AuthContext, get_auth_context
from ...transferegov import (
    MUNICIPALITY_SORTS,
    TransferegovWarehouse,
    WarehouseQueryError,
    WarehouseUnavailable,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/transferegov", tags=["transferegov"])


class WarehouseStatus(BaseModel):
    status: Literal["ok"]
    run_id: str
    source_rows: int
    municipalities: int
    proposals: int


class PaginatedResult(BaseModel):
    items: list[dict[str, Any]]
    total: int
    offset: int
    limit: int


def get_warehouse(settings: Annotated[Settings, Depends(get_settings)]) -> TransferegovWarehouse:
    return TransferegovWarehouse(
        settings.transferegov_duckdb_path,
        require_approved=settings.transferegov_require_approved,
    )


def _safe_call(call):
    try:
        return call()
    except WarehouseUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except WarehouseQueryError as exc:
        logger.exception("Falha em consulta Transferegov")
        raise HTTPException(status_code=503, detail="Warehouse Transferegov indisponível.") from exc


@router.get("/status", response_model=WarehouseStatus)
def status(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
) -> WarehouseStatus:
    metadata = _safe_call(warehouse.metadata)
    return WarehouseStatus(status="ok", **metadata.__dict__)


@router.get("/resumo", response_model=dict[str, Any])
def resumo(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
) -> dict[str, Any]:
    return _safe_call(warehouse.resumo)


@router.get("/metadados", response_model=list[dict[str, Any]])
def metadados(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
) -> list[dict[str, Any]]:
    """Base territorial do recorte, para a interface rotular os painéis.

    O warehouse territorializa por PROPONENTE, não por local de execução.
    A definição em português de cada raiz vem daqui — o frontend lê e exibe,
    em vez de cada tela inventar o próprio rótulo.
    """
    return _safe_call(warehouse.metadados)


@router.get("/municipios", response_model=PaginatedResult)
def municipios(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    q: str | None = Query(default=None, max_length=100),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    sort_by: str = Query(default="municipio"),
    order: Literal["asc", "desc"] = "asc",
) -> dict[str, Any]:
    if sort_by not in MUNICIPALITY_SORTS:
        raise HTTPException(status_code=422, detail="Ordenação Transferegov inválida.")
    return _safe_call(
        lambda: warehouse.municipios(
            q=q, offset=offset, limit=limit, sort_by=sort_by, order=order
        )
    )


@router.get("/municipios/{ibge_code}", response_model=dict[str, Any])
def municipio(
    ibge_code: str,
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
) -> dict[str, Any]:
    if len(ibge_code) != 7 or not ibge_code.isdigit():
        raise HTTPException(status_code=422, detail="Código IBGE inválido.")
    result = _safe_call(lambda: warehouse.municipio(ibge_code))
    if result is None:
        raise HTTPException(status_code=404, detail="Município sem dados Transferegov.")
    return result


@router.get("/propostas", response_model=PaginatedResult)
def propostas(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    ibge_code: str | None = Query(default=None, min_length=7, max_length=7),
    ano: int | None = Query(default=None, ge=1990, le=2100),
    situacao: str | None = Query(default=None, max_length=160),
    q: str | None = Query(default=None, max_length=200),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
) -> dict[str, Any]:
    return _safe_call(
        lambda: warehouse.propostas(
            ibge_code=ibge_code,
            ano=ano,
            situacao=situacao,
            q=q,
            offset=offset,
            limit=limit,
        )
    )


@router.get("/convenios", response_model=PaginatedResult)
def convenios(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    ibge_code: str | None = Query(default=None, min_length=7, max_length=7),
    ano: int | None = Query(default=None, ge=1990, le=2100),
    situacao: str | None = Query(default=None, max_length=160),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
) -> dict[str, Any]:
    return _safe_call(
        lambda: warehouse.convenios(
            ibge_code=ibge_code,
            ano=ano,
            situacao=situacao,
            offset=offset,
            limit=limit,
        )
    )
