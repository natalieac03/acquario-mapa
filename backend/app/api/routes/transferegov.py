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
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001 — fronteira da API: aqui é traduzir, não engolir
        # Um erro que chega aqui é bug ou ambiente quebrado — e a pior
        # resposta possível é um 500 sem corpo, que na tela vira só "status
        # 500" e obriga a caçar o traceback às cegas. O log fica com o
        # traceback completo; a tela fica com a classe do erro, que já
        # aponta a direção (BinderException = esquema, IOException = arquivo).
        logger.exception("Erro inesperado em consulta Transferegov")
        raise HTTPException(
            status_code=500,
            detail=(
                f"Erro interno ao consultar o warehouse ({type(exc).__name__}: "
                f"{str(exc)[:160]}). O traceback completo está no log do backend."
            ),
        ) from exc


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


@router.get("/emendas/resumo", response_model=dict[str, Any])
def emendas_resumo(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    ano_min: int | None = Query(default=None, ge=2000, le=2100),
    ano_max: int | None = Query(default=None, ge=2000, le=2100),
) -> dict[str, Any]:
    """Totais estaduais de emendas, com a cobertura partidária declarada.

    Sem `ano_min`, aplica o piso padrão (2018). A série completa começa em
    2010 e continua no warehouse: `?ano_min=2010` alcança tudo.
    """
    return _safe_call(lambda: warehouse.emendas_resumo(ano_min=ano_min, ano_max=ano_max))


@router.get("/emendas/municipios", response_model=PaginatedResult)
def emendas_municipios(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    q: str | None = Query(default=None, max_length=100),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=250, ge=1, le=500),
    sort_by: str = Query(default="valor"),
    order: Literal["asc", "desc"] = "desc",
    ano_min: int | None = Query(default=None, ge=2000, le=2100),
    ano_max: int | None = Query(default=None, ge=2000, le=2100),
    partido: str | None = Query(default=None, max_length=40),
    parlamentar: str | None = Query(default=None, max_length=120),
) -> dict[str, Any]:
    if sort_by not in TransferegovWarehouse.EMENDA_MUNICIPALITY_SORTS:
        raise HTTPException(status_code=400, detail=f"sort_by inválido: {sort_by}")
    return _safe_call(
        lambda: warehouse.emendas_municipios(
            q=q, offset=offset, limit=limit, sort_by=sort_by, order=order,
            ano_min=ano_min, ano_max=ano_max,
            partido=partido, parlamentar=parlamentar,
        )
    )


@router.get("/emendas/partidos", response_model=list[dict[str, Any]])
def emendas_partidos(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    ibge_code: str | None = Query(default=None, max_length=7),
    ano_min: int | None = Query(default=None, ge=2000, le=2100),
    ano_max: int | None = Query(default=None, ge=2000, le=2100),
) -> list[dict[str, Any]]:
    """Por partido: estadual sem `ibge_code`, municipal com ele."""
    return _safe_call(
        lambda: warehouse.emendas_partidos(
            ibge_code=ibge_code, ano_min=ano_min, ano_max=ano_max
        )
    )


@router.get("/emendas/parlamentares", response_model=PaginatedResult)
def emendas_parlamentares(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    ibge_code: str | None = Query(default=None, max_length=7),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    ano_min: int | None = Query(default=None, ge=2000, le=2100),
    ano_max: int | None = Query(default=None, ge=2000, le=2100),
) -> dict[str, Any]:
    return _safe_call(
        lambda: warehouse.emendas_parlamentares(
            ibge_code=ibge_code, offset=offset, limit=limit,
            ano_min=ano_min, ano_max=ano_max,
        )
    )


@router.get("/emendas/parlamentares/execucao", response_model=dict[str, Any])
def emendas_execucao_parlamentar(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    parlamentar: str = Query(min_length=1, max_length=120),
    ano_min: int | None = Query(default=None, ge=2000, le=2100),
    ano_max: int | None = Query(default=None, ge=2000, le=2100),
) -> dict[str, Any]:
    """Destinado vs desembolsado pela União de um autor, em valores absolutos.

    O desembolso vem rateado proporcionalmente à participação do autor nas
    emendas assinadas de cada proposta (`criterio_rateio` na resposta) — sem
    isso, convênio cofinanciado contaria inteiro para cada autor.
    """
    return _safe_call(
        lambda: warehouse.emendas_execucao_parlamentar(
            parlamentar=parlamentar, ano_min=ano_min, ano_max=ano_max
        )
    )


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
