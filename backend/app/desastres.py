# SQL analítico mantém aliases do contrato juntos; algumas linhas excedem o
# limite visual para não fragmentar expressões que precisam ser auditáveis.
# ruff: noqa: E501
from __future__ import annotations

import json
import logging
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any, Literal


logger = logging.getLogger(__name__)


class DesastresUnavailable(RuntimeError):
    """O produto não está configurado ou não passou pelo gate publicado."""


class DesastresQueryError(RuntimeError):
    """Uma consulta conhecida falhou, sem revelar SQL ou caminhos."""


API_VIEWS = {
    "eventos_municipais",
    "eventos_naturais",
    "resumo_municipal_anual",
    "resumo_municipal_tipologia",
    "resumo_municipal_grupo",
    "ranking_recorrencia_municipal",
    "indicadores_danos_humanos",
    "indicadores_danos_materiais",
    "indicadores_prejuizos",
    "serie_anual",
}

EVENT_COLUMNS = {
    "protocolo_s2id",
    "municipio_ibge_codigo",
    "municipio_nome",
    "uf",
    "data_evento",
    "data_registro",
    "cobrade",
    "tipologia_codigo",
    "tipologia_descricao",
    "grupo_desastre",
    "status",
    "mortos",
    "feridos",
    "enfermos",
    "desabrigados",
    "desalojados",
    "desaparecidos",
    "afetados",
    "habitacoes_danificadas",
    "habitacoes_destruidas",
    "instalacoes_saude_danificadas",
    "instalacoes_saude_destruidas",
    "instalacoes_ensino_danificadas",
    "instalacoes_ensino_destruidas",
    "danos_materiais",
    "prejuizo_publico",
    "prejuizo_privado",
    "prejuizo_total_fonte",
    "ano",
    "mes",
    "is_reconhecido",
    "is_desastre_natural",
    "total_deslocados",
    "total_prejuizo",
    "has_divergencia_prejuizo",
}

MINIMUM_COLUMNS = {
    "eventos_municipais": EVENT_COLUMNS,
    "eventos_naturais": {"protocolo_s2id", "municipio_ibge_codigo", "is_desastre_natural"},
    "resumo_municipal_anual": {"ano", "municipio_ibge_codigo", "quantidade_registros"},
    "resumo_municipal_tipologia": {
        "municipio_ibge_codigo",
        "tipologia_codigo",
        "quantidade_registros",
    },
    "resumo_municipal_grupo": {"municipio_ibge_codigo", "grupo_desastre", "quantidade_registros"},
    "ranking_recorrencia_municipal": {"municipio_ibge_codigo", "quantidade_registros", "posicao"},
    "indicadores_danos_humanos": {"municipio_ibge_codigo", "afetados", "total_deslocados"},
    "indicadores_danos_materiais": {"municipio_ibge_codigo", "danos_materiais"},
    "indicadores_prejuizos": {"municipio_ibge_codigo", "prejuizo_total_fonte"},
    "serie_anual": {"ano", "quantidade_registros"},
}

METRICS = {
    "quantidade_registros": "count(*)",
    "quantidade_protocolos_distintos": "count(DISTINCT protocolo_s2id)",
    "quantidade_reconhecida": "count(*) FILTER (WHERE is_reconhecido IS TRUE)",
    "afetados": "sum(afetados)",
    "total_deslocados": "sum(total_deslocados)",
    "mortos": "sum(mortos)",
    "danos_materiais": "sum(danos_materiais)",
    "prejuizo_total_fonte": "sum(prejuizo_total_fonte)",
}
MUNICIPALITY_SORTS = {"municipio", *METRICS}
EVENT_SORTS = {"data_evento", "data_registro", "municipio", "status"}
STATUSES = {"Registro", "Reconhecido"}
PUBLIC_EVENT_COLUMNS = [
    "protocolo_s2id",
    "municipio_ibge_codigo",
    "municipio_nome",
    "uf",
    "data_evento",
    "data_registro",
    "cobrade",
    "tipologia_codigo",
    "tipologia_descricao",
    "grupo_desastre",
    "status",
    "mortos",
    "feridos",
    "enfermos",
    "desabrigados",
    "desalojados",
    "desaparecidos",
    "afetados",
    "habitacoes_danificadas",
    "habitacoes_destruidas",
    "instalacoes_saude_danificadas",
    "instalacoes_saude_destruidas",
    "instalacoes_ensino_danificadas",
    "instalacoes_ensino_destruidas",
    "danos_materiais",
    "prejuizo_publico",
    "prejuizo_privado",
    "prejuizo_total_fonte",
    "ano",
    "mes",
    "is_reconhecido",
    "is_desastre_natural",
    "total_deslocados",
    "total_prejuizo",
    "has_divergencia_prejuizo",
]


@dataclass(frozen=True)
class Filters:
    ano: int | None = None
    mes: int | None = None
    municipio: str | None = None
    tipologia: str | None = None
    grupo: str | None = None
    status: str | None = None
    is_reconhecido: bool | None = None
    is_desastre_natural: bool | None = None


def _public(value: Any) -> Any:
    if isinstance(value, Decimal):
        return format(value, "f")
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    if isinstance(value, dict):
        return {key: _public(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_public(item) for item in value]
    return value


def _rows(cursor: Any) -> list[dict[str, Any]]:
    columns = [item[0] for item in cursor.description]
    return _public([dict(zip(columns, row, strict=True)) for row in cursor.fetchall()])


class DesastresWarehouse:
    def __init__(self, database_path: Path | None, *, require_approved: bool = True):
        self.database_path = database_path.resolve() if database_path else None
        self.require_approved = require_approved

    def _status(self, path: Path) -> dict[str, Any]:
        try:
            payload = json.loads((path.parent / "final_status.json").read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise DesastresUnavailable(
                "Status do produto de desastres indisponível ou inválido."
            ) from exc
        if self.require_approved and (
            payload.get("status") != "APPROVED" or payload.get("gate_error_count") != 0
        ):
            raise DesastresUnavailable("Produto de desastres não aprovado para consumo.")
        return payload

    def _validated_path(self) -> Path:
        path = self.database_path
        if path is None:
            raise DesastresUnavailable("Produto de desastres não configurado.")
        if not path.is_file():
            raise DesastresUnavailable("Warehouse de desastres indisponível.")
        self._status(path)
        return path

    @contextmanager
    def connection(self) -> Iterator[Any]:
        path = self._validated_path()
        try:
            import duckdb
        except ImportError as exc:
            raise DesastresUnavailable("Suporte ao warehouse de desastres indisponível.") from exc
        connection = None
        try:
            connection = duckdb.connect(str(path), read_only=True)
            self._validate_schema(connection)
            yield connection
        except (DesastresUnavailable, DesastresQueryError):
            raise
        except Exception as exc:
            logger.exception("Falha original ao consultar o warehouse de desastres")
            raise DesastresQueryError("Falha ao consultar o produto de desastres.") from exc
        finally:
            if connection is not None:
                connection.close()

    def _validate_schema(self, connection: Any) -> None:
        rows = connection.execute(
            "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'api'"
        ).fetchall()
        columns: dict[str, set[str]] = {}
        for view, column in rows:
            columns.setdefault(view, set()).add(column)
        if not API_VIEWS.issubset(columns):
            raise DesastresUnavailable(
                "Warehouse de desastres incompatível: view obrigatória ausente."
            )
        if any(
            not required.issubset(columns.get(view, set()))
            for view, required in MINIMUM_COLUMNS.items()
        ):
            raise DesastresUnavailable(
                "Warehouse de desastres incompatível: coluna obrigatória ausente."
            )

    def _where(self, filters: Filters) -> tuple[str, list[Any]]:
        clauses: list[str] = []
        params: list[Any] = []
        mapping = {
            "ano": filters.ano,
            "mes": filters.mes,
            "municipio_ibge_codigo": filters.municipio,
            "tipologia_codigo": filters.tipologia,
            "grupo_desastre": filters.grupo,
            "status": filters.status,
            "is_reconhecido": filters.is_reconhecido,
            "is_desastre_natural": filters.is_desastre_natural,
        }
        for column, value in mapping.items():
            if value is not None:
                clauses.append(f"{column} = ?")
                params.append(value)
        return (" WHERE " + " AND ".join(clauses) if clauses else "", params)

    def status(self) -> dict[str, Any]:
        path = self._validated_path()
        payload = self._status(path)
        with self.connection() as connection:
            municipalities = connection.execute(
                "SELECT count(DISTINCT municipio_ibge_codigo) FROM api.eventos_municipais"
            ).fetchone()[0]
            years = [
                row[0]
                for row in connection.execute(
                    "SELECT DISTINCT ano FROM api.eventos_municipais ORDER BY ano"
                ).fetchall()
            ]
        return {
            "status": "available",
            "approved": payload.get("status") == "APPROVED",
            "rows": int(payload.get("rows", 0)),
            "natural_rows": int(payload.get("natural_rows", 0)),
            "municipalities_with_records": municipalities,
            "years": years,
            "api_views": sorted(API_VIEWS),
        }

    def resumo(self, filters: Filters) -> dict[str, Any]:
        where, params = self._where(filters)
        sql = f"""SELECT count(*) AS quantidade_registros,
          count(DISTINCT protocolo_s2id) AS quantidade_protocolos_distintos,
          count(DISTINCT municipio_ibge_codigo) AS municipios_com_registro,
          count(*) FILTER (WHERE is_reconhecido IS TRUE) AS quantidade_reconhecida,
          count(*) FILTER (WHERE status = 'Registro') AS quantidade_status_registro,
          count(*) FILTER (WHERE is_desastre_natural IS TRUE) AS quantidade_naturais,
          count(*) FILTER (WHERE is_desastre_natural IS FALSE) AS quantidade_nao_naturais,
          sum(mortos) AS mortos, sum(feridos) AS feridos, sum(afetados) AS afetados,
          sum(total_deslocados) AS total_deslocados, sum(danos_materiais) AS danos_materiais,
          sum(prejuizo_publico) AS prejuizo_publico, sum(prejuizo_privado) AS prejuizo_privado,
          sum(prejuizo_total_fonte) AS prejuizo_total_fonte,
          sum(total_prejuizo) AS prejuizo_total_derivado,
          count(*) FILTER (WHERE has_divergencia_prejuizo IS TRUE) AS quantidade_divergencias_prejuizo,
          count(mortos) AS valores_mortos_nao_ausentes, count(feridos) AS valores_feridos_nao_ausentes,
          count(afetados) AS valores_afetados_nao_ausentes,
          count(danos_materiais) AS valores_danos_materiais_nao_ausentes,
          count(prejuizo_total_fonte) AS valores_prejuizo_total_fonte_nao_ausentes
          FROM api.eventos_municipais{where}"""
        with self.connection() as connection:
            return _rows(connection.execute(sql, params))[0]

    def serie(self, filters: Filters, granularidade: Literal["ano", "mes"]) -> list[dict[str, Any]]:
        where, params = self._where(filters)
        group = "ano" if granularidade == "ano" else "ano, mes"
        with self.connection() as connection:
            return _rows(
                connection.execute(
                    f"SELECT {group}, count(*) quantidade_registros, count(DISTINCT protocolo_s2id) quantidade_protocolos_distintos, sum(afetados) afetados, sum(prejuizo_total_fonte) prejuizo_total_fonte FROM api.eventos_municipais{where} GROUP BY {group} ORDER BY {group}",
                    params,
                )
            )

    def municipios(
        self,
        filters: Filters,
        *,
        metric: str,
        offset: int,
        limit: int,
        sort_by: str,
        order: Literal["asc", "desc"],
    ) -> dict[str, Any]:
        where, params = self._where(filters)
        aggregates = ", ".join(f"{sql} AS {name}" for name, sql in METRICS.items())
        metric_expression = METRICS[metric]
        sort = "municipio_nome" if sort_by == "municipio" else sort_by
        direction = "ASC" if order == "asc" else "DESC"
        base = f"FROM api.eventos_municipais{where} GROUP BY municipio_ibge_codigo, municipio_nome"
        with self.connection() as connection:
            total = connection.execute(
                f"SELECT count(*) FROM (SELECT 1 {base})", params
            ).fetchone()[0]
            items = _rows(
                connection.execute(
                    f"SELECT municipio_ibge_codigo, municipio_nome, {aggregates}, {metric_expression} AS valor {base} ORDER BY {sort} {direction} NULLS LAST, municipio_nome ASC LIMIT ? OFFSET ?",
                    [*params, limit, offset],
                )
            )
        return {"items": items, "total": total, "offset": offset, "limit": limit, "metric": metric}

    def distribuicao(
        self, filters: Filters, dimension: Literal["tipologia", "grupo"]
    ) -> list[dict[str, Any]]:
        where, params = self._where(filters)
        columns = (
            "tipologia_codigo, tipologia_descricao"
            if dimension == "tipologia"
            else "grupo_desastre"
        )
        with self.connection() as connection:
            return _rows(
                connection.execute(
                    f"SELECT {columns}, count(*) quantidade_registros, count(DISTINCT protocolo_s2id) quantidade_protocolos_distintos FROM api.eventos_municipais{where} GROUP BY {columns} ORDER BY quantidade_registros DESC, {columns}",
                    params,
                )
            )

    def eventos(
        self,
        filters: Filters,
        *,
        offset: int,
        limit: int,
        sort_by: str,
        order: Literal["asc", "desc"],
    ) -> dict[str, Any]:
        where, params = self._where(filters)
        sort = {
            "municipio": "municipio_nome",
            "data_evento": "data_evento",
            "data_registro": "data_registro",
            "status": "status",
        }[sort_by]
        direction = "ASC" if order == "asc" else "DESC"
        projection = ", ".join(PUBLIC_EVENT_COLUMNS)
        with self.connection() as connection:
            total = connection.execute(
                f"SELECT count(*) FROM api.eventos_municipais{where}", params
            ).fetchone()[0]
            items = _rows(
                connection.execute(
                    f"SELECT {projection} FROM api.eventos_municipais{where} ORDER BY {sort} {direction} NULLS LAST, protocolo_s2id ASC LIMIT ? OFFSET ?",
                    [*params, limit, offset],
                )
            )
        return {"items": items, "total": total, "offset": offset, "limit": limit}

    def municipio(self, codigo: str, filters: Filters) -> dict[str, Any] | None:
        scoped = Filters(**{**filters.__dict__, "municipio": codigo})
        summary = self.resumo(scoped)
        if summary["quantidade_registros"] == 0:
            return None
        return {
            "codigo_ibge": codigo,
            "resumo": summary,
            "serie": self.serie(scoped, "ano"),
            "tipologias": self.distribuicao(scoped, "tipologia"),
            "grupos": self.distribuicao(scoped, "grupo"),
            "eventos_recentes": self.eventos(
                scoped, offset=0, limit=20, sort_by="data_evento", order="desc"
            )["items"],
        }
