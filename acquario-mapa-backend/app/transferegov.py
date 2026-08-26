from __future__ import annotations

import json
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal


class WarehouseUnavailable(RuntimeError):
    """O warehouse não está configurado ou não passou pelo gate de produção."""


class WarehouseQueryError(RuntimeError):
    """Uma consulta conhecida falhou sem expor SQL ou caminhos ao cliente."""


# As chaves são o contrato HTTP (?sort_by=municipio continua valendo); os
# valores são as colunas reais do warehouse, que desde a materialização do
# core nomeiam a base territorial: município e UF são DO PROPONENTE, não da
# execução (ver api.metadados no DuckDB).
MUNICIPALITY_SORTS = {
    "municipio": "municipio_proponente",
    "propostas": "quantidade_propostas",
    "convenios": "quantidade_convenios",
    "valor_repasse": "valor_repasse_convenios",
    "valor_pago": "valor_pago",
}


@dataclass(frozen=True)
class WarehouseMetadata:
    run_id: str
    source_rows: int
    municipalities: int
    proposals: int


def _rows(cursor: Any) -> list[dict[str, Any]]:
    columns = [item[0] for item in cursor.description]
    return [dict(zip(columns, row, strict=True)) for row in cursor.fetchall()]


class TransferegovWarehouse:
    """Consultas parametrizadas ao DuckDB analítico, sempre em modo read-only."""

    def __init__(self, database_path: Path | None, *, require_approved: bool = True):
        self.database_path = database_path.resolve() if database_path else None
        self.require_approved = require_approved

    def metadata(self) -> WarehouseMetadata:
        path = self._validated_database_path()
        status_path = path.parent / "final_status.json"
        try:
            payload = json.loads(status_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise WarehouseUnavailable("Status do warehouse indisponível ou inválido.") from exc
        return WarehouseMetadata(
            run_id=str(payload.get("run_id", "")),
            source_rows=int(payload.get("source_rows", 0)),
            municipalities=int(payload.get("municipalities", 0)),
            proposals=int(payload.get("proposals", 0)),
        )

    def _validated_database_path(self) -> Path:
        path = self.database_path
        if path is None:
            raise WarehouseUnavailable("Warehouse Transferegov não configurado.")
        if not path.is_file():
            raise WarehouseUnavailable("Warehouse Transferegov não encontrado.")

        if self.require_approved:
            status_path = path.parent / "final_status.json"
            try:
                payload = json.loads(status_path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError) as exc:
                raise WarehouseUnavailable("Status do warehouse indisponível ou inválido.") from exc
            if payload.get("status") != "APPROVED" or int(payload.get("gate_error_count", -1)) != 0:
                raise WarehouseUnavailable("Warehouse Transferegov não aprovado para consumo.")
        return path

    @contextmanager
    def connection(self) -> Iterator[Any]:
        path = self._validated_database_path()
        try:
            import duckdb
        except ImportError as exc:
            raise WarehouseUnavailable("Suporte a DuckDB não instalado.") from exc

        connection = None
        try:
            connection = duckdb.connect(str(path), read_only=True)
            yield connection
        except WarehouseUnavailable:
            raise
        except Exception as exc:
            raise WarehouseQueryError("Falha ao consultar o warehouse Transferegov.") from exc
        finally:
            if connection is not None:
                connection.close()

    def metadados(self) -> list[dict[str, Any]]:
        """Base territorial declarada do recorte, uma linha por raiz.

        É daqui que a interface deve tirar o rótulo do painel: o warehouse
        afirma "recursos por município DO PROPONENTE", e escrever outra coisa
        na tela é afirmar mais do que o dado sustenta.
        """
        with self.connection() as connection:
            return _rows(connection.execute("SELECT * FROM api.metadados"))

    def resumo(self) -> dict[str, Any]:
        with self.connection() as connection:
            result = _rows(connection.execute("SELECT * FROM api.resumo_geral"))
        if len(result) != 1:
            raise WarehouseQueryError("Resumo analítico inconsistente.")
        return result[0]

    def municipios(
        self,
        *,
        q: str | None,
        offset: int,
        limit: int,
        sort_by: str,
        order: Literal["asc", "desc"],
    ) -> dict[str, Any]:
        sort_column = MUNICIPALITY_SORTS[sort_by]
        filters: list[str] = []
        params: list[Any] = []
        if q and q.strip():
            filters.append("lower(municipio_proponente) LIKE ?")
            params.append(f"%{q.strip().casefold()}%")
        where = f"WHERE {' AND '.join(filters)}" if filters else ""
        order_sql = "ASC" if order == "asc" else "DESC"
        with self.connection() as connection:
            total = int(
                connection.execute(
                    f"SELECT count(*) FROM api.indicadores_municipio {where}", params
                ).fetchone()[0]
            )
            items = _rows(
                connection.execute(
                    f"""
                    SELECT * FROM api.indicadores_municipio
                    {where}
                    ORDER BY {sort_column} {order_sql}, municipio_proponente ASC
                    LIMIT ? OFFSET ?
                    """,
                    [*params, limit, offset],
                )
            )
        return {"items": items, "total": total, "offset": offset, "limit": limit}

    def municipio(self, ibge_code: str) -> dict[str, Any] | None:
        with self.connection() as connection:
            rows = _rows(
                connection.execute(
                    "SELECT * FROM api.indicadores_municipio WHERE cod_municipio_ibge = ?",
                    [ibge_code],
                )
            )
        return rows[0] if rows else None

    def propostas(
        self,
        *,
        ibge_code: str | None,
        ano: int | None,
        situacao: str | None,
        q: str | None,
        offset: int,
        limit: int,
    ) -> dict[str, Any]:
        filters: list[str] = []
        params: list[Any] = []
        if ibge_code:
            filters.append("cod_municipio_ibge = ?")
            params.append(ibge_code)
        if ano is not None:
            filters.append("ano_proposta = ?")
            params.append(ano)
        if situacao and situacao.strip():
            filters.append("lower(situacao_proposta) = ?")
            params.append(situacao.strip().casefold())
        if q and q.strip():
            filters.append("(lower(objeto_proposta) LIKE ? OR lower(nome_proponente) LIKE ?)")
            term = f"%{q.strip().casefold()}%"
            params.extend([term, term])
        where = f"WHERE {' AND '.join(filters)}" if filters else ""
        with self.connection() as connection:
            total = int(
                connection.execute(
                    f"SELECT count(*) FROM api.propostas {where}", params
                ).fetchone()[0]
            )
            items = _rows(
                connection.execute(
                    f"""
                    SELECT * FROM api.propostas {where}
                    ORDER BY data_proposta DESC NULLS LAST, id_proposta
                    LIMIT ? OFFSET ?
                    """,
                    [*params, limit, offset],
                )
            )
        return {"items": items, "total": total, "offset": offset, "limit": limit}

    def convenios(
        self,
        *,
        ibge_code: str | None,
        ano: int | None,
        situacao: str | None,
        offset: int,
        limit: int,
    ) -> dict[str, Any]:
        filters: list[str] = []
        params: list[Any] = []
        if ibge_code:
            filters.append("p.cod_municipio_ibge = ?")
            params.append(ibge_code)
        if ano is not None:
            filters.append("c.ano_convenio = ?")
            params.append(ano)
        if situacao and situacao.strip():
            filters.append("lower(c.situacao_convenio) = ?")
            params.append(situacao.strip().casefold())
        where = f"WHERE {' AND '.join(filters)}" if filters else ""
        base = f"""
            FROM api.convenios c
            LEFT JOIN (
                SELECT id_proposta,
                       any_value(cod_municipio_ibge) AS cod_municipio_ibge,
                       any_value(municipio_proponente) AS municipio_proponente,
                       any_value(uf_proponente) AS uf_proponente
                FROM api.propostas
                GROUP BY id_proposta
            ) p USING (id_proposta)
            {where}
        """
        with self.connection() as connection:
            total = int(connection.execute(f"SELECT count(*) {base}", params).fetchone()[0])
            items = _rows(
                connection.execute(
                    f"""
                    SELECT c.*, p.cod_municipio_ibge, p.municipio_proponente, p.uf_proponente
                    {base}
                    ORDER BY c.data_assinatura DESC NULLS LAST, c.numero_convenio
                    LIMIT ? OFFSET ?
                    """,
                    [*params, limit, offset],
                )
            )
        return {"items": items, "total": total, "offset": offset, "limit": limit}
