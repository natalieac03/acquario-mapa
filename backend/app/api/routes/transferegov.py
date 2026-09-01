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


class TermoDaBusca(BaseModel):
    """Como o motor LEU o termo — parte da resposta, não metadado opcional.

    Uma busca que decide sozinha entre "código da proposta" e "número do
    convênio" e não conta o que decidiu devolve um resultado que ninguém
    consegue conferir. `interpretacoes` traz cada leitura confirmada pelo
    dado com sua contagem; `texto_livre` diz que nenhuma casou e a procura
    foi por palavra.
    """

    texto: str | None
    interpretacoes: list[dict[str, Any]]
    texto_livre: bool


class BuscaEmendasResult(PaginatedResult):
    termo: TermoDaBusca
    #: Emendas distintas (`chave_emenda`) em TODO o resultado, não só na
    #: página. `total` conta registros emenda x proposta, e os dois divergem
    #: sempre que uma emenda rega mais de uma proposta.
    emendas_distintas: int
    #: As emendas candidatas, quando o termo foi lido como identificador e
    #: casou mais de uma. É o que torna possível escolher: `numero_emenda`
    #: não identifica emenda, e sem esta lista as candidatas ficariam
    #: espalhadas pelas páginas de registros.
    candidatas: list[dict[str, Any]]
    #: Teto de linhas de uma exportação. A tela declara antes de exportar.
    teto_exportacao: int
    criterio_rateio: str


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


@router.get("/emendas/busca", response_model=BuscaEmendasResult)
def emendas_busca(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    q: str | None = Query(default=None, max_length=200),
    ano_min: int | None = Query(default=None, ge=2000, le=2100),
    ano_max: int | None = Query(default=None, ge=2000, le=2100),
    ibge_code: str | None = Query(default=None, min_length=7, max_length=7),
    parlamentar: str | None = Query(default=None, max_length=120),
    partido: str | None = Query(default=None, max_length=40),
    tipo_parlamentar: str | None = Query(default=None, max_length=40),
    situacao_proposta: str | None = Query(default=None, max_length=200),
    situacao_convenio: str | None = Query(default=None, max_length=200),
    abrangencia: str | None = Query(default=None, max_length=40),
    desembolso: Literal["com_desembolso", "sem_desembolso", "sem_convenio"] | None = None,
    impositiva: bool | None = Query(default=None),
    valor_min: float | None = Query(default=None, ge=0),
    valor_max: float | None = Query(default=None, ge=0),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(
        default=50, ge=1, le=TransferegovWarehouse.TETO_EXPORTACAO_BUSCA
    ),
    sort_by: str = Query(default="valor"),
    order: Literal["asc", "desc"] = "desc",
) -> dict[str, Any]:
    """Localiza emendas no GRÃO — uma linha por (emenda x proposta).

    É a única rota de emendas que não agrega. `q` é lido pelo FORMATO
    (chave, número da emenda, código ou número da proposta, CNPJ, código
    IBGE) e, quando o formato é ambíguo, TODAS as leituras que o dado
    confirma são aplicadas: a resposta traz `termo.interpretacoes` com a
    contagem de cada uma, e cada linha traz `casou_por`. Sem formato
    reconhecido, cai para texto livre em município, proponente, parlamentar
    e objeto da proposta, sem acento.

    `limit` vai até o teto de exportação (`teto_exportacao` na resposta) e
    NUNCA trunca em silêncio: pedir mais que isso é 422, e cabe a quem chama
    comparar `total` com o teto antes de exportar.
    """
    if sort_by not in TransferegovWarehouse.EMENDA_BUSCA_SORTS:
        raise HTTPException(status_code=422, detail=f"sort_by inválido: {sort_by}")
    if valor_min is not None and valor_max is not None and valor_min > valor_max:
        raise HTTPException(
            status_code=422, detail="valor_min não pode ser maior que valor_max."
        )
    return _safe_call(
        lambda: warehouse.emendas_busca(
            q=q,
            ano_min=ano_min,
            ano_max=ano_max,
            ibge_code=ibge_code,
            parlamentar=parlamentar,
            partido=partido,
            tipo_parlamentar=tipo_parlamentar,
            situacao_proposta=situacao_proposta,
            situacao_convenio=situacao_convenio,
            abrangencia=abrangencia,
            desembolso=desembolso,
            impositiva=impositiva,
            valor_min=valor_min,
            valor_max=valor_max,
            offset=offset,
            limit=limit,
            sort_by=sort_by,
            order=order,
        )
    )


@router.get("/emendas/facetas", response_model=dict[str, Any])
def emendas_facetas(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    q: str | None = Query(default=None, max_length=200),
    ano_min: int | None = Query(default=None, ge=2000, le=2100),
    ano_max: int | None = Query(default=None, ge=2000, le=2100),
    ibge_code: str | None = Query(default=None, min_length=7, max_length=7),
    parlamentar: str | None = Query(default=None, max_length=120),
    partido: str | None = Query(default=None, max_length=40),
    tipo_parlamentar: str | None = Query(default=None, max_length=40),
    situacao_proposta: str | None = Query(default=None, max_length=200),
    situacao_convenio: str | None = Query(default=None, max_length=200),
    abrangencia: str | None = Query(default=None, max_length=40),
    natureza: str | None = Query(default=None, max_length=40),
    desembolso: Literal["com_desembolso", "sem_desembolso", "sem_convenio"] | None = None,
    impositiva: bool | None = Query(default=None),
    valor_min: float | None = Query(default=None, ge=0),
    valor_max: float | None = Query(default=None, ge=0),
) -> dict[str, Any]:
    """Quantos resultados cada valor de cada eixo deixaria, no recorte atual.

    Aceita exatamente os mesmos parâmetros de `/emendas/busca`, e é para ser
    chamada com eles: é o que permite escolher um filtro sabendo o que ele
    devolve, em vez de descobrir depois que zera o resultado.

    Cada eixo é contado com todos os filtros MENOS o dele próprio — escolher
    "PT" não pode zerar a contagem dos outros partidos, senão a lista deixa de
    ser um mapa das opções e vira um beco sem saída.
    """
    return _safe_call(
        lambda: warehouse.emendas_facetas(
            q=q, ano_min=ano_min, ano_max=ano_max, ibge_code=ibge_code,
            parlamentar=parlamentar, partido=partido,
            tipo_parlamentar=tipo_parlamentar,
            situacao_proposta=situacao_proposta,
            situacao_convenio=situacao_convenio, abrangencia=abrangencia,
            natureza=natureza, desembolso=desembolso, impositiva=impositiva,
            valor_min=valor_min, valor_max=valor_max,
        )
    )


@router.get("/emendas/parlamentares/panorama", response_model=dict[str, Any])
def emendas_panorama_parlamentar(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
    parlamentar: str = Query(min_length=1, max_length=120),
    ano_min: int | None = Query(default=None, ge=2000, le=2100),
    ano_max: int | None = Query(default=None, ge=2000, le=2100),
) -> dict[str, Any]:
    """Tudo o que o warehouse sabe sobre as emendas de UM autor, numa resposta.

    Uma rota só porque os números se conferem uns contra os outros: o funil
    fecha com o total, a soma dos municípios fecha com o funil, e a série por
    ano também. Sete requisições independentes divergiriam no dia em que uma
    delas mudasse de janela sem as outras.

    A resposta DECLARA os dois critérios de que os percentuais dependem: a
    regra de rateio (`taxas.criterio_rateio`) e o recorte da taxa municipal
    (`recorte_municipal.criterio`), com o que ficou de fora dela listado em
    `recorte_municipal.fora_do_recorte`.
    """
    resultado = _safe_call(
        lambda: warehouse.emendas_panorama_parlamentar(
            parlamentar=parlamentar, ano_min=ano_min, ano_max=ano_max
        )
    )
    if resultado is None:
        raise HTTPException(
            status_code=404,
            detail="Nenhuma emenda deste autor no período consultado.",
        )
    return resultado


@router.get("/emendas/{chave_emenda}", response_model=dict[str, Any])
def emenda_detalhe(
    chave_emenda: str,
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
) -> dict[str, Any]:
    """Detalhe de UMA emenda, pela chave (`codigo_programa|numero_emenda`).

    A chave, e não o número: o número da emenda se repete — no RS são 1.428
    números para 4.635 emendas, e o mesmo número reaparece em até 22 chaves.
    Quem chega aqui já escolheu na lista qual delas quer.

    Declarada DEPOIS das rotas de nome fixo (`/emendas/resumo`,
    `/emendas/municipios`, `/emendas/partidos`, `/emendas/parlamentares`,
    `/emendas/busca`) de propósito: como o parâmetro casa qualquer segmento,
    declarar antes engoliria todas elas.
    """
    if len(chave_emenda) > 60:
        raise HTTPException(status_code=422, detail="Chave de emenda inválida.")
    resultado = _safe_call(lambda: warehouse.emenda_detalhe(chave_emenda))
    if resultado is None:
        raise HTTPException(status_code=404, detail="Emenda não encontrada.")
    return resultado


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
