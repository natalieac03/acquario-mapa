"""Consultas parametrizadas ao warehouse Transferegov (DuckDB analítico, read-only).

WarehouseUnavailable: str(exc) é o detalhe para quem administra (log; resposta só em
desenvolvimento); ao cliente vai mensagem_segura. A variável apontando para uma PASTA (um
.env truncado faz isso) ganha diagnóstico próprio. As chaves de *_SORTS são o contrato HTTP;
os valores, colunas reais: município e UF são DO PROPONENTE, não da execução (api.metadados),
e a interface tira o rótulo daí. Emendas: só leitura de marts materializadas, sem agregação
aqui nem soma no frontend. Piso padrão 2018 (o dado desde 2010 continua; `ano_min` o
alcança). _exigir_emendas_por_ano confere `ano_emenda` antes e devolve 503 com a instrução.
_janela é a cláusula de ano única dos recortes (total e barras nunca divergem). O resumo
traz os valores sem partido e não identificado; partidos não filtram essas categorias.
Ranking: recorte por partido (mart partido×município×ano) OU parlamentar (grão da emenda,
parâmetro antes dos da janela), nunca os dois; distintos não somam entre anos.
"""

from __future__ import annotations

import json
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal, NotRequired, TypedDict, Unpack

from . import estado
from .consulta_warehouse import Filtros, ordenacao, paginar
from .consulta_warehouse import rows as _rows

MENSAGEM_SEGURA = "Warehouse Transferegov indisponível nesta instalação."


class WarehouseUnavailable(RuntimeError):
    mensagem_segura = MENSAGEM_SEGURA


class WarehouseQueryError(RuntimeError):
    pass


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


class ConsultaDoRanking(TypedDict):
    q: str | None
    offset: int
    limit: int
    sort_by: str
    order: Literal["asc", "desc"]
    ano_min: NotRequired[int | None]
    ano_max: NotRequired[int | None]
    partido: NotRequired[str | None]
    parlamentar: NotRequired[str | None]


class TransferegovWarehouse:
    def __init__(
        self,
        database_path: Path | None,
        *,
        require_approved: bool = True,
        detalhar_erros: bool = False,
    ):
        self.database_path = database_path.resolve() if database_path else None
        self.require_approved = require_approved
        self.detalhar_erros = detalhar_erros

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
        if path.is_dir():
            raise WarehouseUnavailable(
                f"TRANSFEREGOV_DUCKDB_PATH aponta para uma pasta ({path}), não para o "
                "arquivo .duckdb. Complete o caminho até "
                f".../warehouse/acquario_{estado.UF.lower()}.duckdb."
            )
        if not path.is_file():
            raise WarehouseUnavailable(
                f"Warehouse Transferegov não encontrado em {path}. Confira o "
                "TRANSFEREGOV_DUCKDB_PATH no .env do backend."
            )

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
        filtros = Filtros()
        filtros.contem(q, "municipio_proponente")
        ordem = f"{ordenacao(MUNICIPALITY_SORTS, sort_by, order)}, municipio_proponente ASC"
        with self.connection() as connection:
            return paginar(
                connection,
                f"FROM api.indicadores_municipio {filtros.where()}",
                filtros.params,
                ordem=ordem,
                pagina=(offset, limit),
            )

    def municipio(self, ibge_code: str) -> dict[str, Any] | None:
        with self.connection() as connection:
            rows = _rows(
                connection.execute(
                    "SELECT * FROM api.indicadores_municipio WHERE cod_municipio_ibge = ?",
                    [ibge_code],
                )
            )
        return rows[0] if rows else None

    ANO_MINIMO_PADRAO = 2018

    EMENDA_MUNICIPALITY_SORTS = {
        "municipio": "municipio_proponente",
        "valor": "valor_emendas",
        "quantidade": "quantidade_emendas",
    }

    _emendas_schema_ok: bool = False

    def _exigir_emendas_por_ano(self, connection: Any) -> None:
        if self._emendas_schema_ok:
            return
        tem_tabela = connection.execute(
            "SELECT count(*) FROM information_schema.tables "
            "WHERE table_schema = 'mart' AND table_name = 'emendas_resumo'"
        ).fetchone()[0]
        if not tem_tabela:
            raise WarehouseUnavailable(
                "O warehouse não tem as marts de emendas. Reconstrua-o com a versão "
                "atual do acquario-data: rm -rf .../warehouse && acquario-data "
                "build-warehouse transferegov --run-dir ... --production --update-current"
            )
        tem_ano = connection.execute(
            "SELECT count(*) FROM information_schema.columns "
            "WHERE table_schema = 'mart' AND table_name = 'emendas_resumo' "
            "AND column_name = 'ano_emenda'"
        ).fetchone()[0]
        if not tem_ano:
            raise WarehouseUnavailable(
                "O warehouse tem as marts de emendas SEM o ano no grão (versão "
                "anterior). Reconstrua-o com a versão atual do acquario-data para "
                "habilitar o recorte temporal."
            )
        self._emendas_schema_ok = True

    def _janela(self, ano_min: int | None, ano_max: int | None) -> tuple[str, list[Any]]:
        piso = self.ANO_MINIMO_PADRAO if ano_min is None else ano_min
        clausula = ["ano_emenda >= ?"]
        params: list[Any] = [piso]
        if ano_max is not None:
            clausula.append("ano_emenda <= ?")
            params.append(ano_max)
        return " AND ".join(clausula), params

    def emendas_resumo(
        self, *, ano_min: int | None = None, ano_max: int | None = None
    ) -> dict[str, Any]:
        janela, params = self._janela(ano_min, ano_max)
        with self.connection() as connection:
            self._exigir_emendas_por_ano(connection)
            linhas = _rows(
                connection.execute(
                    f"""
                    SELECT
                        min(ano_emenda) AS primeiro_ano,
                        max(ano_emenda) AS ultimo_ano,
                        sum(quantidade_emendas)::BIGINT AS quantidade_emendas,
                        sum(valor_total)::DECIMAL(38,2) AS valor_total,
                        sum(valor_com_partido)::DECIMAL(38,2) AS valor_com_partido,
                        sum(valor_sem_partido_atribuivel)::DECIMAL(38,2)
                            AS valor_sem_partido_atribuivel,
                        sum(valor_nao_identificado)::DECIMAL(38,2) AS valor_nao_identificado,
                        sum(valor_atribuido_sem_revisao)::DECIMAL(38,2)
                            AS valor_atribuido_sem_revisao
                    FROM api.emendas_resumo WHERE {janela}
                    """,
                    params,
                )
            )
            distintos = connection.execute(
                f"""
                SELECT count(DISTINCT cod_municipio_ibge), count(DISTINCT nome_parlamentar)
                FROM core.emendas_atribuidas WHERE {janela}
                """,
                params,
            ).fetchone()
        if len(linhas) != 1:
            raise WarehouseQueryError("Resumo de emendas inconsistente.")
        return {
            **linhas[0],
            "municipios_alcancados": int(distintos[0]),
            "parlamentares_distintos": int(distintos[1]),
        }

    def emendas_municipios(
        self, **consulta: Unpack[ConsultaDoRanking]
    ) -> dict[str, Any]:
        partido, parlamentar = consulta.get("partido"), consulta.get("parlamentar")
        if partido and parlamentar:
            raise WarehouseQueryError(
                "Filtre por partido OU por parlamentar, não pelos dois."
            )
        criterio = ordenacao(
            self.EMENDA_MUNICIPALITY_SORTS, consulta["sort_by"], consulta["order"]
        )
        ordem = f"{criterio}, municipio_proponente ASC"
        janela, params = self._janela(consulta.get("ano_min"), consulta.get("ano_max"))
        origem, colunas_extras, filtros = self._recorte_do_ranking(
            Filtros([janela], params), partido, parlamentar
        )
        filtros.contem(consulta["q"], "municipio_proponente")
        agregado = f"""
            SELECT cod_municipio_ibge,
                   any_value(municipio_proponente) AS municipio_proponente,
                   sum(quantidade_emendas)::BIGINT AS quantidade_emendas,
                   sum(valor_emendas)::DECIMAL(38,2) AS valor_emendas,
                   {colunas_extras}
                   min(ano_emenda) AS primeiro_ano,
                   max(ano_emenda) AS ultimo_ano
            FROM {origem} WHERE {" AND ".join(filtros.clausulas)}
            GROUP BY cod_municipio_ibge
        """
        with self.connection() as connection:
            self._exigir_emendas_por_ano(connection)
            return paginar(
                connection, f"FROM ({agregado})", filtros.params, ordem=ordem,
                pagina=(consulta["offset"], consulta["limit"]),
            )

    @staticmethod
    def _recorte_do_ranking(
        filtros: Filtros, partido: str | None, parlamentar: str | None
    ) -> tuple[str, str, Filtros]:
        if partido:
            filtros.igual("partido = ?", partido.strip().upper())
            return "api.emendas_partido_municipio", "", filtros
        if parlamentar:
            filtros.params = [parlamentar.strip(), *filtros.params]
            origem = """(
                SELECT cod_municipio_ibge, municipio_proponente,
                       1 AS quantidade_emendas, ano_emenda,
                       valor_repasse_emenda AS valor_emendas
                FROM core.emendas_atribuidas
                WHERE nome_parlamentar = ?
            )"""
            return origem, "", filtros
        colunas_extras = "sum(valor_impositivas)::DECIMAL(38,2) AS valor_impositivas,"
        return "api.emendas_municipio", colunas_extras, filtros

    def emendas_partidos(
        self,
        *,
        ibge_code: str | None,
        ano_min: int | None = None,
        ano_max: int | None = None,
    ) -> list[dict[str, Any]]:
        janela, params = self._janela(ano_min, ano_max)
        origem = "api.emendas_partido"
        if ibge_code:
            origem = "api.emendas_partido_municipio"
            janela = f"{janela} AND cod_municipio_ibge = ?"
            params = [*params, ibge_code]
        with self.connection() as connection:
            self._exigir_emendas_por_ano(connection)
            return _rows(
                connection.execute(
                    f"""
                    SELECT partido,
                           sum(quantidade_emendas)::BIGINT AS quantidade_emendas,
                           sum(valor_emendas)::DECIMAL(38,2) AS valor_emendas
                    FROM {origem} WHERE {janela}
                    GROUP BY partido
                    ORDER BY valor_emendas DESC
                    """,
                    params,
                )
            )

    def emendas_parlamentares(
        self,
        *,
        ibge_code: str | None,
        offset: int,
        limit: int,
        ano_min: int | None = None,
        ano_max: int | None = None,
    ) -> dict[str, Any]:
        janela, params = self._janela(ano_min, ano_max)
        base = f"""
            FROM (
                SELECT nome_parlamentar,
                       any_value(tipo_parlamentar) AS tipo_parlamentar,
                       any_value(partido) AS partido,
                       any_value(origem_do_partido) AS origem_do_partido,
                       sum(quantidade_emendas)::BIGINT AS quantidade_emendas,
                       sum(valor_emendas)::DECIMAL(38,2) AS valor_emendas
                FROM api.emendas_parlamentar WHERE {janela}
                GROUP BY nome_parlamentar
            )
        """
        if ibge_code:
            base = f"""
                FROM (
                    SELECT nome_parlamentar,
                           any_value(tipo_parlamentar) AS tipo_parlamentar,
                           any_value(partido) AS partido,
                           any_value(origem_do_partido) AS origem_do_partido,
                           count(*)::BIGINT AS quantidade_emendas,
                           sum(valor_repasse_emenda)::DECIMAL(38,2) AS valor_emendas
                    FROM core.emendas_atribuidas
                    WHERE {janela} AND cod_municipio_ibge = ?
                    GROUP BY nome_parlamentar
                )
            """
            params = [*params, ibge_code]
        with self.connection() as connection:
            self._exigir_emendas_por_ano(connection)
            return paginar(
                connection, base, params, ordem="valor_emendas DESC", pagina=(offset, limit)
            )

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
        filtros = Filtros()
        if ibge_code:
            filtros.igual("cod_municipio_ibge = ?", ibge_code)
        if ano is not None:
            filtros.igual("ano_proposta = ?", ano)
        if situacao and situacao.strip():
            filtros.igual("lower(situacao_proposta) = ?", situacao.strip().casefold())
        filtros.contem(q, "objeto_proposta", "nome_proponente")
        with self.connection() as connection:
            return paginar(
                connection,
                f"FROM api.propostas {filtros.where()}",
                filtros.params,
                ordem="data_proposta DESC NULLS LAST, id_proposta",
                pagina=(offset, limit),
            )

    def convenios(
        self,
        *,
        ibge_code: str | None,
        ano: int | None,
        situacao: str | None,
        offset: int,
        limit: int,
    ) -> dict[str, Any]:
        filtros = Filtros()
        if ibge_code:
            filtros.igual("p.cod_municipio_ibge = ?", ibge_code)
        if ano is not None:
            filtros.igual("c.ano_convenio = ?", ano)
        if situacao and situacao.strip():
            filtros.igual("lower(c.situacao_convenio) = ?", situacao.strip().casefold())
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
            {filtros.where()}
        """
        with self.connection() as connection:
            return paginar(
                connection,
                base,
                filtros.params,
                ordem="c.data_assinatura DESC NULLS LAST, c.numero_convenio",
                pagina=(offset, limit),
                selecao="c.*, p.cod_municipio_ibge, p.municipio_proponente, p.uf_proponente",
            )
