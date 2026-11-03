from __future__ import annotations

import logging
from dataclasses import asdict, dataclass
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


@dataclass
class ParametrosDoFiltro:
    ano: Annotated[int | None, Query(ge=2023, le=2025)] = None
    mes: Annotated[int | None, Query(ge=1, le=12)] = None
    municipio: Annotated[str | None, Query(pattern=r"^\d{7}$")] = None
    tipologia: Annotated[str | None, Query(max_length=120)] = None
    grupo: Annotated[str | None, Query(max_length=120)] = None
    status: Annotated[str | None, Query(max_length=40)] = None
    is_reconhecido: bool | None = None
    is_desastre_natural: bool | None = None


@dataclass
class PaginaDosMunicipios:
    metric: str = "quantidade_registros"
    offset: Annotated[int, Query(ge=0)] = 0
    limit: Annotated[int, Query(ge=1, le=500)] = 100
    sort_by: str = "quantidade_registros"
    order: Literal["asc", "desc"] = "desc"


@dataclass
class PaginaDosEventos:
    offset: Annotated[int, Query(ge=0)] = 0
    limit: Annotated[int, Query(ge=1, le=200)] = 50
    sort_by: str = "data_evento"
    order: Literal["asc", "desc"] = "desc"


def _filters(p: Annotated[ParametrosDoFiltro, Depends()]) -> Filters:
    if p.status is not None and p.status not in STATUSES:
        raise HTTPException(422, "Status inválido.")
    if p.status == "Reconhecido" and p.is_reconhecido is False:
        raise HTTPException(422, "status e is_reconhecido são contraditórios.")
    if p.status == "Registro" and p.is_reconhecido is True:
        raise HTTPException(422, "status e is_reconhecido são contraditórios.")
    return Filters(
        p.ano, p.mes, p.municipio, p.tipologia, p.grupo, p.status,
        p.is_reconhecido, p.is_desastre_natural,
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
    pagina: Annotated[PaginaDosMunicipios, Depends()],
    filters: Common,
):
    if pagina.metric not in METRICS or pagina.sort_by not in MUNICIPALITY_SORTS:
        raise HTTPException(422, "Métrica ou ordenação inválida.")
    return _safe(lambda: warehouse.municipios(filters, **asdict(pagina)))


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
    pagina: Annotated[PaginaDosEventos, Depends()],
    filters: Common,
):
    if pagina.sort_by not in EVENT_SORTS:
        raise HTTPException(422, "Ordenação inválida.")
    return _safe(lambda: warehouse.eventos(filters, **asdict(pagina)))
