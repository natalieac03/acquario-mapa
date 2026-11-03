"""Montagem de SQL parametrizado para o warehouse DuckDB.

Só nomes de coluna fixos do código entram no texto do SQL (filtros, ordenação por allowlist
cuja chave é o contrato HTTP); todo valor vindo da requisição vai como parâmetro, na mesma
ordem das cláusulas. O filtro "contém" normaliza a coluna como o termo (normalizar_busca) e
trata "%"/"_" do usuário como literal. Total e página usam o mesmo FROM/WHERE.
"""

from __future__ import annotations

from typing import Any, Literal

from .busca import padrao_contem


def _contem(coluna: str) -> str:
    return f"strip_accents(lower({coluna})) LIKE ? ESCAPE '\\'"


def rows(cursor: Any) -> list[dict[str, Any]]:
    columns = [item[0] for item in cursor.description]
    return [dict(zip(columns, row, strict=True)) for row in cursor.fetchall()]


class Filtros:
    def __init__(self, clausulas: list[str] | None = None, params: list[Any] | None = None):
        self.clausulas = list(clausulas or [])
        self.params = list(params or [])

    def igual(self, clausula: str, valor: Any) -> None:
        self.clausulas.append(clausula)
        self.params.append(valor)

    def contem(self, q: str | None, *colunas: str) -> None:
        if not (q and q.strip()):
            return
        if len(colunas) == 1:
            self.clausulas.append(_contem(colunas[0]))
        else:
            self.clausulas.append(f"({' OR '.join(_contem(coluna) for coluna in colunas)})")
        self.params.extend([padrao_contem(q)] * len(colunas))

    def where(self) -> str:
        return f"WHERE {' AND '.join(self.clausulas)}" if self.clausulas else ""


def ordenacao(sorts: dict[str, str], sort_by: str, order: Literal["asc", "desc"]) -> str:
    return f"{sorts[sort_by]} {'ASC' if order == 'asc' else 'DESC'}"


def paginar(
    connection: Any,
    origem: str,
    params: list[Any],
    *,
    ordem: str,
    pagina: tuple[int, int],
    selecao: str = "*",
) -> dict[str, Any]:
    offset, limit = pagina
    total = int(connection.execute(f"SELECT count(*) {origem}", params).fetchone()[0])
    items = rows(
        connection.execute(
            f"SELECT {selecao} {origem} ORDER BY {ordem} LIMIT ? OFFSET ?",
            [*params, limit, offset],
        )
    )
    return {"items": items, "total": total, "offset": offset, "limit": limit}
