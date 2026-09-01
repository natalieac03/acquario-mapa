from __future__ import annotations

import json
import re
import unicodedata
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


def _slug_parlamentar(nome: str) -> str:
    """Espelha o parlamentar_slug do warehouse (core.emendas_relacoes).

    O contrato HTTP continua recebendo o NOME como veio da listagem de
    parlamentares; o slug é derivado aqui com a mesma regra do acquario-data
    (minúsculas sem acento, blocos não alfanuméricos viram um hífen), para o
    filtro sobreviver a diferenças de caixa e acentuação.
    """
    sem_acento = "".join(
        caractere
        for caractere in unicodedata.normalize("NFD", nome or "")
        if unicodedata.category(caractere) != "Mn"
    )
    return re.sub(r"[^a-z0-9]+", "-", sem_acento.lower()).strip("-")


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
        if path.is_dir():
            # O erro de configuração mais fácil de cometer e o mais difícil de
            # enxergar num "não encontrado" genérico: a variável apontando
            # para uma PASTA (um .env truncado num copia-e-cola faz isso).
            raise WarehouseUnavailable(
                f"TRANSFEREGOV_DUCKDB_PATH aponta para uma pasta ({path}), não para o "
                "arquivo .duckdb. Complete o caminho até o arquivo do banco "
                "(ex.: .../current/warehouse-autoria-v2/acquario_rs.duckdb)."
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

    # --- Emendas parlamentares -------------------------------------------
    # A aba de emendas consome quatro recortes. Todos saem de marts
    # materializadas: nenhuma agregação acontece aqui, e nenhuma soma é
    # refeita no frontend.

    #: Piso do recorte temporal quando a requisição não especifica. As
    #: emendas existem desde 2010 no warehouse, mas o padrão da campanha é
    #: 2018 — as duas últimas legislaturas. O dado antigo NÃO foi apagado:
    #: basta passar `ano_min` para alcançá-lo, ou mudar a env var.
    ANO_MINIMO_PADRAO = 2018

    EMENDA_MUNICIPALITY_SORTS = {
        "municipio": "municipio_proponente",
        "valor": "valor_emendas",
        "quantidade": "quantidade_emendas",
    }

    _emendas_schema_ok: bool = False

    def _exigir_emendas_por_ano(self, connection: Any) -> None:
        """Verifica o esquema ANTES de consultar, para falhar com diagnóstico.

        As rotas de emendas exigem marts com `ano_emenda` no grão. Contra um
        warehouse construído antes dessa mudança, o DuckDB devolvia um erro de
        coluna inexistente que subia como 500 cru — e a tela só conseguia
        dizer "status 500", que não aponta para a solução. A verificação
        transforma isso num 503 com a instrução exata, porque a causa não é
        indisponibilidade nem bug: é o banco ser mais velho que a API.
        """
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
        # O modo parlamentar lê da mart de AUTORIA, que ganhou ano no grão na
        # mesma leva (warehouse-autoria-v2). Contra um banco mais velho, o
        # DuckDB estouraria BinderException por coluna inexistente e a tela
        # veria um 500 cru; aqui vira 503 com a instrução exata.
        tem_autoria = connection.execute(
            "SELECT count(*) FROM information_schema.tables "
            "WHERE table_schema = 'mart' AND table_name = 'emendas_autoria_municipio'"
        ).fetchone()[0]
        if not tem_autoria:
            raise WarehouseUnavailable(
                "O warehouse não tem as marts de autoria de emendas "
                "(mart.emendas_autoria_municipio). Reconstrua-o com a versão "
                "atual do acquario-data (warehouse-autoria-v2 ou posterior)."
            )
        tem_ano_autoria = connection.execute(
            "SELECT count(*) FROM information_schema.columns "
            "WHERE table_schema = 'mart' AND table_name = 'emendas_autoria_municipio' "
            "AND column_name = 'ano_emenda'"
        ).fetchone()[0]
        if not tem_ano_autoria:
            raise WarehouseUnavailable(
                "O warehouse tem as marts de autoria SEM o ano no grão (versão "
                "anterior à warehouse-autoria-v2). Reconstrua-o com a versão "
                "atual do acquario-data para habilitar o recorte temporal por "
                "parlamentar."
            )
        self._emendas_schema_ok = True

    def _janela(self, ano_min: int | None, ano_max: int | None) -> tuple[str, list[Any]]:
        """Cláusula de ano compartilhada por todos os recortes de emenda.

        Uma função só para que resumo, ranking, partidos e parlamentares
        NUNCA divirjam de janela: se cada consulta montasse o próprio filtro,
        bastaria um esquecimento para o total do cabeçalho não fechar com a
        soma das barras logo abaixo dele.
        """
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
        """Totais estaduais COM a cobertura declarada.

        Devolve `valor_total` junto de `valor_com_partido`,
        `valor_sem_partido_atribuivel` e `valor_nao_identificado`. A tela
        precisa dos quatro: mostrar o recorte por partido sem dizer que
        metade do dinheiro não tem legenda seria mentir por omissão.
        """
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
            # Municípios e parlamentares distintos não são somáveis entre
            # anos (o mesmo município aparece em vários), então saem de uma
            # contagem própria sobre o grão da emenda.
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
        self,
        *,
        q: str | None,
        offset: int,
        limit: int,
        sort_by: str,
        order: Literal["asc", "desc"],
        ano_min: int | None = None,
        ano_max: int | None = None,
        partido: str | None = None,
        parlamentar: str | None = None,
    ) -> dict[str, Any]:
        """Ranking municipal, com recorte opcional por partido OU parlamentar.

        Os dois recortes alimentam o mapa: "pinte os municípios pelo que o
        PT destinou" ou "pelo que a deputada X destinou". Cada recorte vem da
        origem que tem o grão certo — partido da mart partido×município×ano,
        parlamentar do grão da emenda — e nunca dos dois ao mesmo tempo:
        partido E parlamentar juntos é redundante (o parlamentar já determina
        o partido) e a interseção esconderia isso em silêncio.
        """
        if partido and parlamentar:
            raise WarehouseQueryError(
                "Filtre por partido OU por parlamentar, não pelos dois."
            )
        sort_column = self.EMENDA_MUNICIPALITY_SORTS[sort_by]
        janela, params = self._janela(ano_min, ano_max)
        if parlamentar:
            return self._emendas_municipios_do_parlamentar(
                parlamentar=parlamentar,
                q=q,
                offset=offset,
                limit=limit,
                sort_column=sort_column,
                order=order,
                janela=janela,
                params_janela=params,
            )
        filtros = [janela]
        origem = "api.emendas_municipio"
        colunas_extras = (
            "sum(valor_impositivas)::DECIMAL(38,2) AS valor_impositivas,"
        )
        if partido:
            origem = "api.emendas_partido_municipio"
            filtros.append("partido = ?")
            params.append(partido.strip().upper())
            colunas_extras = ""
        if q and q.strip():
            filtros.append("lower(municipio_proponente) LIKE ?")
            params.append(f"%{q.strip().casefold()}%")
        where = " AND ".join(filtros)
        order_sql = "ASC" if order == "asc" else "DESC"
        agregado = f"""
            SELECT cod_municipio_ibge,
                   any_value(municipio_proponente) AS municipio_proponente,
                   sum(quantidade_emendas)::BIGINT AS quantidade_emendas,
                   sum(valor_emendas)::DECIMAL(38,2) AS valor_emendas,
                   {colunas_extras}
                   min(ano_emenda) AS primeiro_ano,
                   max(ano_emenda) AS ultimo_ano
            FROM {origem} WHERE {where}
            GROUP BY cod_municipio_ibge
        """
        with self.connection() as connection:
            self._exigir_emendas_por_ano(connection)
            total = int(
                connection.execute(f"SELECT count(*) FROM ({agregado})", params).fetchone()[0]
            )
            items = _rows(
                connection.execute(
                    f"""
                    SELECT * FROM ({agregado})
                    ORDER BY {sort_column} {order_sql}, municipio_proponente ASC
                    LIMIT ? OFFSET ?
                    """,
                    [*params, limit, offset],
                )
            )
        return {"items": items, "total": total, "offset": offset, "limit": limit}

    def _emendas_municipios_do_parlamentar(
        self,
        *,
        parlamentar: str,
        q: str | None,
        offset: int,
        limit: int,
        sort_column: str,
        order: Literal["asc", "desc"],
        janela: str,
        params_janela: list[Any],
    ) -> dict[str, Any]:
        """Recorte por autor, lido da mart de AUTORIA (api.emendas_autoria_municipio).

        A mart geral não sabe distinguir "destinado AO município" de
        "destinado a uma entidade estadual sediada nele" — a linhagem de
        autoria sabe, e é essa distinção que este recorte devolve:

        - `valor_emendas` (e `valor_destinado_municipal`): só o que a
          classificação territorial confirma como do município. É o valor
          que o mapa pinta.
        - `valor_supramunicipal_excluido`: destinado a proponente estadual/
          regional sediado ali — visível, mas fora da soma municipal.
        - `categoria_cartografica`: recalculada sobre a janela somada, com a
          MESMA precedência da mart (valor > zero confirmado > registro
          supramunicipal > em revisão).
        - `sem_desembolso_registrado`: booleano apenas — nenhum convênio das
          propostas emendadas pelo autor neste município tem desembolso
          registrado (id_proposta -> mart.execucao_por_convenio). Valores e
          taxa de execução ficam para a camada de execução, de propósito.
        """
        slug = _slug_parlamentar(parlamentar)
        filtro_busca = ""
        params_busca: list[Any] = []
        if q and q.strip():
            filtro_busca = " AND lower(municipio_proponente) LIKE ?"
            params_busca = [f"%{q.strip().casefold()}%"]
        recorte = f"""
            SELECT cod_municipio_ibge,
                   any_value(municipio_proponente) AS municipio_proponente,
                   sum(quantidade_relacoes_total)::BIGINT AS quantidade_emendas,
                   sum(valor_destinado_municipal)::DECIMAL(38, 2) AS valor_emendas,
                   sum(valor_destinado_municipal)::DECIMAL(38, 2)
                       AS valor_destinado_municipal,
                   sum(valor_supramunicipal_excluido)::DECIMAL(38, 2)
                       AS valor_supramunicipal_excluido,
                   CASE
                       WHEN sum(valor_destinado_municipal) > 0 THEN 'valor_positivo'
                       WHEN sum(relacoes_zero_confirmado) > 0 THEN 'zero_confirmado'
                       WHEN sum(relacoes_supramunicipais) > 0
                           THEN 'registro_supramunicipal'
                       WHEN sum(relacoes_em_revisao) > 0 THEN 'em_revisao'
                       ELSE 'sem_valor_confirmado'
                   END AS categoria_cartografica,
                   min(ano_emenda) AS primeiro_ano,
                   max(ano_emenda) AS ultimo_ano
            FROM api.emendas_autoria_municipio
            WHERE parlamentar_slug = ? AND {janela}{filtro_busca}
            GROUP BY cod_municipio_ibge
        """
        agregado = f"""
            WITH recorte AS ({recorte}),
            desembolso AS (
                SELECT r.cod_municipio_ibge,
                       coalesce(sum(x.valor_desembolsado), 0) = 0
                           AS sem_desembolso_registrado
                FROM core.emendas_relacoes r
                LEFT JOIN (
                    SELECT id_proposta,
                           sum(valor_desembolsado_eventos) AS valor_desembolsado
                    FROM mart.execucao_por_convenio
                    GROUP BY id_proposta
                ) x ON x.id_proposta = r.id_proposta
                WHERE r.parlamentar_slug = ? AND {janela}
                GROUP BY r.cod_municipio_ibge
            )
            SELECT recorte.*,
                   coalesce(desembolso.sem_desembolso_registrado, true)
                       AS sem_desembolso_registrado
            FROM recorte
            LEFT JOIN desembolso USING (cod_municipio_ibge)
        """
        params = [slug, *params_janela, *params_busca, slug, *params_janela]
        order_sql = "ASC" if order == "asc" else "DESC"
        with self.connection() as connection:
            self._exigir_emendas_por_ano(connection)
            total = int(
                connection.execute(
                    f"""
                    SELECT count(DISTINCT cod_municipio_ibge)
                    FROM api.emendas_autoria_municipio
                    WHERE parlamentar_slug = ? AND {janela}{filtro_busca}
                    """,
                    [slug, *params_janela, *params_busca],
                ).fetchone()[0]
            )
            items = _rows(
                connection.execute(
                    f"""
                    SELECT * FROM ({agregado})
                    ORDER BY {sort_column} {order_sql}, municipio_proponente ASC
                    LIMIT ? OFFSET ?
                    """,
                    [*params, limit, offset],
                )
            )
        return {"items": items, "total": total, "offset": offset, "limit": limit}

    def emendas_execucao_parlamentar(
        self,
        *,
        parlamentar: str,
        ano_min: int | None = None,
        ano_max: int | None = None,
    ) -> dict[str, Any]:
        """Destinado vs desembolsado de UM autor, em valores absolutos.

        - `valor_destinado`: soma das emendas assinadas do autor na janela
          (core.emendas_relacoes.valor_emenda_assinada) — a mesma medida da
          mart de parlamentares, então o total fecha com a listagem.
        - `valor_desembolsado_uniao`: desembolso da União nos convênios das
          propostas emendadas pelo autor (id_proposta ->
          mart.execucao_por_convenio), RATEADO proporcionalmente à
          participação do autor nas emendas assinadas de cada proposta. Sem
          o rateio, um convênio cofinanciado por vários autores entraria
          inteiro na conta de cada um — dupla contagem. O denominador do
          rateio é a proposta INTEIRA (todos os autores, todos os anos),
          porque o cofinanciamento do convênio não muda quando a tela
          recorta a janela; só o numerador acompanha o recorte.

        É "desembolsado pela União", nunca "recebido" ou "aplicado": o dado
        afirma a saída do cofre federal, não a chegada na ponta.
        """
        slug = _slug_parlamentar(parlamentar)
        janela, params_janela = self._janela(ano_min, ano_max)
        with self.connection() as connection:
            self._exigir_emendas_por_ano(connection)
            # Warehouses anteriores à medida assinada não têm a coluna; sem
            # esta guarda a falha seria BinderException crua virando 500.
            tem_assinada = connection.execute(
                "SELECT count(*) FROM information_schema.columns "
                "WHERE table_schema = 'core' AND table_name = 'emendas_relacoes' "
                "AND column_name = 'valor_emenda_assinada'"
            ).fetchone()[0]
            if not tem_assinada:
                raise WarehouseUnavailable(
                    "O warehouse não tem valor_emenda_assinada em "
                    "core.emendas_relacoes (versão anterior à medida assinada). "
                    "Reconstrua-o com a versão atual do acquario-data."
                )
            linhas = _rows(
                connection.execute(
                    f"""
                    WITH desembolso_proposta AS (
                        SELECT id_proposta,
                               sum(valor_desembolsado_eventos) AS valor_desembolsado
                        FROM mart.execucao_por_convenio
                        GROUP BY id_proposta
                    ),
                    assinado_proposta AS (
                        SELECT id_proposta,
                               sum(valor_emenda_assinada) AS valor_assinado_total
                        FROM core.emendas_relacoes
                        GROUP BY id_proposta
                    ),
                    assinado_autor AS (
                        SELECT id_proposta,
                               sum(valor_emenda_assinada) AS valor_assinado_autor
                        FROM core.emendas_relacoes
                        WHERE parlamentar_slug = ? AND {janela}
                        GROUP BY id_proposta
                    )
                    SELECT
                        (SELECT coalesce(sum(valor_emenda_assinada), 0)::DECIMAL(38, 2)
                         FROM core.emendas_relacoes
                         WHERE parlamentar_slug = ? AND {janela}) AS valor_destinado,
                        (SELECT coalesce(sum(
                             d.valor_desembolsado * a.valor_assinado_autor
                                 / nullif(t.valor_assinado_total, 0)
                         ), 0)::DECIMAL(38, 2)
                         FROM assinado_autor a
                         JOIN assinado_proposta t USING (id_proposta)
                         JOIN desembolso_proposta d USING (id_proposta))
                            AS valor_desembolsado_uniao
                    """,
                    [slug, *params_janela, slug, *params_janela],
                )
            )
        if len(linhas) != 1:
            raise WarehouseQueryError("Execução por parlamentar inconsistente.")
        return {
            **linhas[0],
            # A tela repete o critério para o leitor; a API o declara para
            # que trocar a regra de rateio nunca seja silencioso.
            "criterio_rateio": "proporcional_emenda_assinada_por_proposta",
        }

    def emendas_partidos(
        self,
        *,
        ibge_code: str | None,
        ano_min: int | None = None,
        ano_max: int | None = None,
    ) -> list[dict[str, Any]]:
        """Por partido: estadual quando `ibge_code` é nulo, municipal quando não.

        As categorias SEM PARTIDO ATRIBUIVEL e NAO IDENTIFICADO vêm na lista,
        nunca filtradas — são 50% do dinheiro e some-las produziria um
        gráfico cuja soma não bate com o total do estado.
        """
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
            # Recorte municipal precisa voltar ao grão da emenda: a mart de
            # parlamentar é estadual por definição.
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
            total = int(connection.execute(f"SELECT count(*) {base}", params).fetchone()[0])
            items = _rows(
                connection.execute(
                    f"SELECT * {base} ORDER BY valor_emendas DESC LIMIT ? OFFSET ?",
                    [*params, limit, offset],
                )
            )
        return {"items": items, "total": total, "offset": offset, "limit": limit}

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
