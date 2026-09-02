from __future__ import annotations

from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query

from ...dependencies import AuthContext, get_auth_context
from ...emendas_parlamentares import (
    METRICAS,
    ORDENACOES,
    ORDENACOES_PROPOSTAS,
    TETO_PROPOSTAS,
    AnalisePorParlamentar,
    Recorte,
    normalizar_slugs,
    slug_valido,
)
from ...transferegov import TransferegovWarehouse
from .transferegov import _safe_call, get_warehouse

"""Rotas genéricas de análise por parlamentar.

Nenhuma rota tem nome de pessoa: o segmento `{slug}` é o `parlamentar_slug`
do warehouse. Todas recebem o MESMO recorte (`ano_min`, `ano_max`, `uf`,
`tipo_autoria`, `metrica`), lido por `_recorte()` — um lugar só, para que
ranking, perfil e comparação nunca divirjam de filtro.
"""

router = APIRouter(prefix="/emendas", tags=["emendas-parlamentares"])

Metrica = Literal["assinado", "cadastrado"]


def get_analise(
    warehouse: Annotated[TransferegovWarehouse, Depends(get_warehouse)],
) -> AnalisePorParlamentar:
    return AnalisePorParlamentar(warehouse)


def _recorte(
    ano_min: int | None = Query(default=None, ge=2000, le=2100),
    ano_max: int | None = Query(default=None, ge=2000, le=2100),
    uf: str | None = Query(default=None, min_length=2, max_length=2),
    tipo_autoria: str = Query(default="todos", max_length=40),
    metrica: Metrica = Query(default="assinado"),
) -> Recorte:
    recorte = Recorte(
        ano_min=ano_min, ano_max=ano_max, uf=uf, tipo_autoria=tipo_autoria, metrica=metrica
    )
    try:
        recorte.validar()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return recorte


def _slug(slug: str) -> str:
    if not slug_valido(slug):
        raise HTTPException(status_code=422, detail="Slug de parlamentar inválido.")
    return slug


def _ou_404(resultado: Any) -> Any:
    if resultado is None:
        raise HTTPException(
            status_code=404, detail="Parlamentar não encontrado no warehouse."
        )
    return resultado


def _ordenar(ordenar: str, aceitas: dict[str, str]) -> str:
    if ordenar not in aceitas:
        raise HTTPException(status_code=422, detail=f"ordenar inválido: {ordenar}")
    return ordenar


@router.get("/parlamentares", response_model=dict[str, Any])
def listar_parlamentares(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    analise: Annotated[AnalisePorParlamentar, Depends(get_analise)],
    recorte: Annotated[Recorte, Depends(_recorte)],
    q: str | None = Query(default=None, max_length=120),
    partido: str | None = Query(default=None, max_length=40),
    ordenar: str = Query(default="valor"),
    order: Literal["asc", "desc"] = "desc",
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=500),
) -> dict[str, Any]:
    """Ranking geral, recalculado a cada filtro e a cada critério de ordenação."""
    _ordenar(ordenar, ORDENACOES)
    return _safe_call(
        lambda: analise.ranking(
            recorte, q=q, partido=partido, ordenar=ordenar, order=order,
            offset=offset, limit=limit,
        )
    )


@router.get("/parlamentares/filtros", response_model=dict[str, Any])
def filtros_parlamentares(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    analise: Annotated[AnalisePorParlamentar, Depends(get_analise)],
    recorte: Annotated[Recorte, Depends(_recorte)],
) -> dict[str, Any]:
    """As opções de filtro que o dado oferece — partidos, tipos, UFs, anos."""
    return _safe_call(lambda: analise.filtros(recorte))


@router.get("/parlamentares/consolidado", response_model=dict[str, Any])
def consolidado_parlamentares(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    analise: Annotated[AnalisePorParlamentar, Depends(get_analise)],
    recorte: Annotated[Recorte, Depends(_recorte)],
    slugs: str = Query(min_length=1, max_length=4000),
) -> dict[str, Any]:
    """Um número por medida para o CONJUNTO selecionado no ranking.

    Não é a soma das linhas da tabela: proposta e município alcançados por mais
    de um dos selecionados contam uma vez só, enquanto os valores somam — cada
    autor tem parcela própria. A regra inteira, e o porquê, em
    `AnalisePorParlamentar.consolidado`.
    """
    try:
        lista = normalizar_slugs(slugs.split(","))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return _safe_call(lambda: analise.consolidado(lista, recorte))


@router.get("/comparacao", response_model=dict[str, Any])
def comparacao(
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    analise: Annotated[AnalisePorParlamentar, Depends(get_analise)],
    recorte: Annotated[Recorte, Depends(_recorte)],
    a: str = Query(min_length=1, max_length=120),
    b: str = Query(min_length=1, max_length=120),
    ordenar: str = Query(default="valor"),
) -> dict[str, Any]:
    """Dois perfis no MESMO recorte, numa resposta só."""
    _slug(a)
    _slug(b)
    if a == b:
        raise HTTPException(status_code=422, detail="Escolha dois parlamentares diferentes.")
    _ordenar(ordenar, ORDENACOES)
    return _ou_404(_safe_call(lambda: analise.comparacao(a, b, recorte, ordenar=ordenar)))


@router.get("/parlamentares/{slug}/resumo", response_model=dict[str, Any])
def resumo_parlamentar(
    slug: str,
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    analise: Annotated[AnalisePorParlamentar, Depends(get_analise)],
    recorte: Annotated[Recorte, Depends(_recorte)],
    ordenar: str = Query(default="valor"),
) -> dict[str, Any]:
    _slug(slug)
    _ordenar(ordenar, ORDENACOES)
    return _ou_404(_safe_call(lambda: analise.resumo(slug, recorte, ordenar=ordenar)))


@router.get("/parlamentares/{slug}/municipios", response_model=dict[str, Any])
def municipios_parlamentar(
    slug: str,
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    analise: Annotated[AnalisePorParlamentar, Depends(get_analise)],
    recorte: Annotated[Recorte, Depends(_recorte)],
) -> dict[str, Any]:
    _slug(slug)
    return _ou_404(_safe_call(lambda: analise.municipios(slug, recorte)))


@router.get("/parlamentares/{slug}/evolucao", response_model=dict[str, Any])
def evolucao_parlamentar(
    slug: str,
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    analise: Annotated[AnalisePorParlamentar, Depends(get_analise)],
    recorte: Annotated[Recorte, Depends(_recorte)],
) -> dict[str, Any]:
    _slug(slug)
    return _ou_404(_safe_call(lambda: analise.evolucao(slug, recorte)))


@router.get("/parlamentares/{slug}/autoria", response_model=dict[str, Any])
def autoria_parlamentar(
    slug: str,
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    analise: Annotated[AnalisePorParlamentar, Depends(get_analise)],
    recorte: Annotated[Recorte, Depends(_recorte)],
) -> dict[str, Any]:
    _slug(slug)
    return _ou_404(_safe_call(lambda: analise.autoria(slug, recorte)))


@router.get("/parlamentares/{slug}/propostas", response_model=dict[str, Any])
def propostas_parlamentar(
    slug: str,
    _context: Annotated[AuthContext, Depends(get_auth_context)],
    analise: Annotated[AnalisePorParlamentar, Depends(get_analise)],
    recorte: Annotated[Recorte, Depends(_recorte)],
    q: str | None = Query(default=None, max_length=200),
    ibge_code: str | None = Query(default=None, min_length=7, max_length=7),
    abrangencia: str | None = Query(default=None, max_length=40),
    situacao_convenio: str | None = Query(default=None, max_length=200),
    desembolso: Literal["com_desembolso", "sem_desembolso", "sem_convenio"] | None = None,
    ordenar: str = Query(default="valor"),
    order: Literal["asc", "desc"] = "desc",
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=TETO_PROPOSTAS),
) -> dict[str, Any]:
    _slug(slug)
    _ordenar(ordenar, ORDENACOES_PROPOSTAS)
    return _ou_404(
        _safe_call(
            lambda: analise.propostas(
                slug, recorte, q=q, ibge_code=ibge_code, abrangencia=abrangencia,
                situacao_convenio=situacao_convenio, desembolso=desembolso,
                ordenar=ordenar, order=order, offset=offset, limit=limit,
            )
        )
    )


__all__ = ["router", "METRICAS"]
