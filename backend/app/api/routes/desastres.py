from __future__ import annotations

import logging
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query

from ...config import Settings, get_settings
from ...dependencies import AuthContext, get_auth_context
from ...desastres import (
    EVENT_SORTS,
    METRICS,
    MUNICIPALITY_SORTS,
    STATUSES,
    DesastresQueryError,
    DesastresUnavailable,
    DesastresWarehouse,
    Filters,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/desastres", tags=["desastres"])


def get_warehouse(settings: Annotated[Settings, Depends(get_settings)]) -> DesastresWarehouse:
    return DesastresWarehouse(
        settings.desastres_duckdb_path, require_approved=settings.desastres_require_approved
    )


def _safe(call):
    try:
        return call()
    except DesastresUnavailable as exc:
        raise HTTPException(503, "Produto de desastres indisponível.") from exc
    except DesastresQueryError as exc:
        logger.exception("Falha controlada no produto de desastres")
        raise HTTPException(503, "Produto de desastres indisponível.") from exc


def _filters(
    ano: int | None = Query(None, ge=2023, le=2025),
    mes: int | None = Query(None, ge=1, le=12),
    municipio: str | None = Query(None, pattern=r"^\d{7}$"),
    tipologia: str | None = Query(None, max_length=120),
    grupo: str | None = Query(None, max_length=120),
    status: str | None = Query(None, max_length=40),
    is_reconhecido: bool | None = None,
    is_desastre_natural: bool | None = None,
) -> Filters:
    if status is not None and status not in STATUSES:
        raise HTTPException(422, "Status inválido.")
    if status == "Reconhecido" and is_reconhecido is False:
        raise HTTPException(422, "status e is_reconhecido são contraditórios.")
    if status == "Registro" and is_reconhecido is True:
        raise HTTPException(422, "status e is_reconhecido são contraditórios.")
    return Filters(
        ano, mes, municipio, tipologia, grupo, status, is_reconhecido, is_desastre_natural
    )


Common = Annotated[Filters, Depends(_filters)]
Warehouse = Annotated[DesastresWarehouse, Depends(get_warehouse)]
Auth = Annotated[AuthContext, Depends(get_auth_context)]


@router.get("/status")
def status(_auth: Auth, warehouse: Warehouse):
    return _safe(warehouse.status)


@router.get("/resumo")
def resumo(_auth: Auth, warehouse: Warehouse, filters: Common):
    return _safe(lambda: warehouse.resumo(filters))


@router.get("/serie")
def serie(
    _auth: Auth, warehouse: Warehouse, filters: Common, granularidade: Literal["ano", "mes"] = "ano"
):
    return _safe(lambda: warehouse.serie(filters, granularidade))


@router.get("/municipios")
def municipios(
    _auth: Auth,
    warehouse: Warehouse,
    filters: Common,
    metric: str = "quantidade_registros",
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    sort_by: str = "quantidade_registros",
    order: Literal["asc", "desc"] = "desc",
):
    if metric not in METRICS or sort_by not in MUNICIPALITY_SORTS:
        raise HTTPException(422, "Métrica ou ordenação inválida.")
    return _safe(
        lambda: warehouse.municipios(
            filters, metric=metric, offset=offset, limit=limit, sort_by=sort_by, order=order
        )
    )


@router.get("/municipios/{codigo_ibge}")
def municipio(codigo_ibge: str, _auth: Auth, warehouse: Warehouse, filters: Common):
    if len(codigo_ibge) != 7 or not codigo_ibge.isdigit():
        raise HTTPException(422, "Código IBGE inválido.")
    item = _safe(lambda: warehouse.municipio(codigo_ibge, filters))
    if item is None:
        raise HTTPException(404, "Município sem registros no recorte.")
    return item


@router.get("/tipologias")
def tipologias(_auth: Auth, warehouse: Warehouse, filters: Common):
    return _safe(lambda: warehouse.distribuicao(filters, "tipologia"))


@router.get("/grupos")
def grupos(_auth: Auth, warehouse: Warehouse, filters: Common):
    return _safe(lambda: warehouse.distribuicao(filters, "grupo"))


@router.get("/eventos")
def eventos(
    _auth: Auth,
    warehouse: Warehouse,
    filters: Common,
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    sort_by: str = "data_evento",
    order: Literal["asc", "desc"] = "desc",
):
    if sort_by not in EVENT_SORTS:
        raise HTTPException(422, "Ordenação inválida.")
    return _safe(
        lambda: warehouse.eventos(filters, offset=offset, limit=limit, sort_by=sort_by, order=order)
    )
