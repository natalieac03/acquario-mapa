"""Rotas do warehouse Transferegov (DuckDB somente leitura): status, metadados, emendas.

O warehouse territorializa por PROPONENTE, não por local de execução; a definição de cada
base vem de /metadados e o frontend exibe esse rótulo em vez de inventar o próprio.
Erros, em _safe_call: WarehouseUnavailable vira 503, e o detalhe (caminho do arquivo, dica
de configuração) só vai na resposta em desenvolvimento e nunca no PUBLIC_DEMO, onde a rota
é pública; vai sempre para o log. Erro inesperado vira 500 sem a mensagem do erro (pode
trazer SQL, caminho, esquema): vai o id da requisição, que casa com a linha do log onde
está o traceback completo.
Emendas sem `ano_min` usam o piso padrão (2018); `?ano_min=2010` alcança a série toda.
"""

from __future__ import annotations

import logging
from dataclasses import asdict, dataclass
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from ...config import Settings, get_settings
from ...dependencies import AuthContext
from ...middleware import REQUEST_ID
from ...public_demo import get_reader_context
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
        detalhar_erros=settings.app_env == "development" and not settings.public_demo,
    )


def _safe_call(warehouse: TransferegovWarehouse, call):
    try:
        return call()
    except WarehouseUnavailable as exc:
        logger.error("Warehouse Transferegov indisponível: %s", exc)
        detalhe = str(exc) if warehouse.detalhar_erros else exc.mensagem_segura
        raise HTTPException(status_code=503, detail=detalhe) from exc
    except WarehouseQueryError as exc:
        logger.exception("Falha em consulta Transferegov")
        raise HTTPException(status_code=503, detail="Warehouse Transferegov indisponível.") from exc
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001 — fronteira da API: aqui é traduzir, não engolir
        request_id = REQUEST_ID.get()
        logger.exception("Erro inesperado em consulta Transferegov (request_id=%s)", request_id)
        raise HTTPException(
            status_code=500,
            detail=(
                "Erro interno ao consultar o warehouse. "
                f"Código da requisição: {request_id}."
            ),
        ) from exc


@router.get("/status", response_model=WarehouseStatus)
def status(
    _context: Annotated[AuthContext | None, Depends(get_reader_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
) -> WarehouseStatus:
    metadata = _safe_call(warehouse, warehouse.metadata)
    return WarehouseStatus(status="ok", **metadata.__dict__)


@router.get("/resumo", response_model=dict[str, Any])
def resumo(
    _context: Annotated[AuthContext | None, Depends(get_reader_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
) -> dict[str, Any]:
    return _safe_call(warehouse, warehouse.resumo)


@router.get(
    "/metadados",
    response_model=list[dict[str, Any]],
    description=(
        "Base territorial do recorte, para a interface rotular os painéis.\n"
        "\n"
        "O warehouse territorializa por PROPONENTE, não por local de execução.\n"
        "A definição em português de cada raiz vem daqui — o frontend lê e exibe,\n"
        "em vez de cada tela inventar o próprio rótulo."
    ),
)
def metadados(
    _context: Annotated[AuthContext | None, Depends(get_reader_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
) -> list[dict[str, Any]]:
    return _safe_call(warehouse, warehouse.metadados)


@router.get("/municipios", response_model=PaginatedResult)
def municipios(
    _context: Annotated[AuthContext | None, Depends(get_reader_context)],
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
        warehouse,
        lambda: warehouse.municipios(
            q=q, offset=offset, limit=limit, sort_by=sort_by, order=order
        )
    )


@router.get("/municipios/{ibge_code}", response_model=dict[str, Any])
def municipio(
    ibge_code: str,
    _context: Annotated[AuthContext | None, Depends(get_reader_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
) -> dict[str, Any]:
    if len(ibge_code) != 7 or not ibge_code.isdigit():
        raise HTTPException(status_code=422, detail="Código IBGE inválido.")
    result = _safe_call(warehouse, lambda: warehouse.municipio(ibge_code))
    if result is None:
        raise HTTPException(status_code=404, detail="Município sem dados Transferegov.")
    return result


@router.get(
    "/emendas/resumo",
    response_model=dict[str, Any],
    description=(
        "Totais estaduais de emendas, com a cobertura partidária declarada.\n"
        "\n"
        "Sem `ano_min`, aplica o piso padrão (2018). A série completa começa em\n"
        "2010 e continua no warehouse: `?ano_min=2010` alcança tudo."
    ),
)
def emendas_resumo(
    _context: Annotated[AuthContext | None, Depends(get_reader_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    ano_min: int | None = Query(default=None, ge=2000, le=2100),
    ano_max: int | None = Query(default=None, ge=2000, le=2100),
) -> dict[str, Any]:
    return _safe_call(
        warehouse, lambda: warehouse.emendas_resumo(ano_min=ano_min, ano_max=ano_max)
    )


@dataclass
class ParametrosDoRanking:
    q: Annotated[str | None, Query(max_length=100)] = None
    offset: Annotated[int, Query(ge=0)] = 0
    limit: Annotated[int, Query(ge=1, le=500)] = 250
    sort_by: Annotated[str, Query()] = "valor"
    order: Literal["asc", "desc"] = "desc"
    ano_min: Annotated[int | None, Query(ge=2000, le=2100)] = None
    ano_max: Annotated[int | None, Query(ge=2000, le=2100)] = None
    partido: Annotated[str | None, Query(max_length=40)] = None
    parlamentar: Annotated[str | None, Query(max_length=120)] = None


@router.get("/emendas/municipios", response_model=PaginatedResult)
def emendas_municipios(
    _context: Annotated[AuthContext | None, Depends(get_reader_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    parametros: Annotated[ParametrosDoRanking, Depends()],
) -> dict[str, Any]:
    sort_by = parametros.sort_by
    if sort_by not in TransferegovWarehouse.EMENDA_MUNICIPALITY_SORTS:
        raise HTTPException(status_code=400, detail=f"sort_by inválido: {sort_by}")
    return _safe_call(
        warehouse, lambda: warehouse.emendas_municipios(**asdict(parametros))
    )


@router.get(
    "/emendas/partidos",
    response_model=list[dict[str, Any]],
    description="Por partido: estadual sem `ibge_code`, municipal com ele.",
)
def emendas_partidos(
    _context: Annotated[AuthContext | None, Depends(get_reader_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    ibge_code: str | None = Query(default=None, max_length=7),
    ano_min: int | None = Query(default=None, ge=2000, le=2100),
    ano_max: int | None = Query(default=None, ge=2000, le=2100),
) -> list[dict[str, Any]]:
    return _safe_call(
        warehouse,
        lambda: warehouse.emendas_partidos(
            ibge_code=ibge_code, ano_min=ano_min, ano_max=ano_max
        )
    )


@router.get("/emendas/parlamentares", response_model=PaginatedResult)
def emendas_parlamentares(
    _context: Annotated[AuthContext | None, Depends(get_reader_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    ibge_code: str | None = Query(default=None, max_length=7),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    ano_min: int | None = Query(default=None, ge=2000, le=2100),
    ano_max: int | None = Query(default=None, ge=2000, le=2100),
) -> dict[str, Any]:
    return _safe_call(
        warehouse,
        lambda: warehouse.emendas_parlamentares(
            ibge_code=ibge_code, offset=offset, limit=limit,
            ano_min=ano_min, ano_max=ano_max,
        )
    )


@dataclass
class ParametrosDasPropostas:
    ibge_code: Annotated[str | None, Query(min_length=7, max_length=7)] = None
    ano: Annotated[int | None, Query(ge=1990, le=2100)] = None
    situacao: Annotated[str | None, Query(max_length=160)] = None
    q: Annotated[str | None, Query(max_length=200)] = None
    offset: Annotated[int, Query(ge=0)] = 0
    limit: Annotated[int, Query(ge=1, le=200)] = 50


@router.get("/propostas", response_model=PaginatedResult)
def propostas(
    _context: Annotated[AuthContext | None, Depends(get_reader_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    parametros: Annotated[ParametrosDasPropostas, Depends()],
) -> dict[str, Any]:
    return _safe_call(warehouse, lambda: warehouse.propostas(**asdict(parametros)))


@router.get("/convenios", response_model=PaginatedResult)
def convenios(
    _context: Annotated[AuthContext | None, Depends(get_reader_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    ibge_code: str | None = Query(default=None, min_length=7, max_length=7),
    ano: int | None = Query(default=None, ge=1990, le=2100),
    situacao: str | None = Query(default=None, max_length=160),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
) -> dict[str, Any]:
    return _safe_call(
        warehouse,
        lambda: warehouse.convenios(
            ibge_code=ibge_code,
            ano=ano,
            situacao=situacao,
            offset=offset,
            limit=limit,
        )
    )
