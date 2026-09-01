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

    #: Ordenações da busca. As chaves são o contrato HTTP; os valores são
    #: colunas da CTE `linhas` (ver `_sql_linhas_de_emenda`).
    EMENDA_BUSCA_SORTS = {
        "valor": "valor_destinado",
        "desembolsado": "valor_desembolsado_uniao",
        "ano": "ano_emenda",
        "municipio": "municipio_proponente",
        "parlamentar": "nome_parlamentar",
        "partido": "partido",
        "emenda": "numero_emenda",
        "proposta": "id_proposta",
    }

    #: Teto de UMA exportação da busca, em linhas.
    #:
    #: 5.000 não é um número redondo escolhido no olho: é o que cobre TODO
    #: recorte que nomeia alguma coisa. No RS, o maior município são 1.064
    #: registros (Porto Alegre), o maior partido 3.514 (PT), o maior
    #: parlamentar 959 (Paulo Paim), o maior ano 1.706 (2012) e a legislatura
    #: atual inteira 3.557. Todos passam com folga. O que não passa são os
    #: recortes que não recortam nada — a base inteira (18.706) e a situação
    #: "Plano de Trabalho Aprovados" (15.291) —, e nesses o certo é o usuário
    #: refinar, não receber um arquivo cortado. Em bytes: ~4,8 MB de JSON numa
    #: requisição, ~1,3 MB de CSV.
    #:
    #: A API NUNCA trunca em silêncio: `limit` acima do teto é 422, e a tela
    #: declara o teto antes de exportar.
    TETO_EXPORTACAO_BUSCA = 5000

    #: Quantas emendas candidatas a busca lista para o usuário escolher.
    #:
    #: Existe por causa de uma armadilha do dado: `numero_emenda` NÃO
    #: identifica emenda. `20230001` casa 22 chaves e 116 registros no RS —
    #: paginados de 50 em 50, as 22 candidatas nunca aparecem juntas, e quem
    #: procurou não tem como escolher qual delas queria. A lista de candidatas
    #: resolve isso mostrando as chaves distintas ANTES das linhas.
    #:
    #: 60 cobre com folga o pior caso conhecido (22) sem virar um segundo
    #: resultado: acima disso o que ajuda é refinar, não rolar.
    LIMITE_CANDIDATAS = 60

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

        As CONTAGENS vêm junto porque "quanto" e "quantas" são a mesma
        pergunta feita de dois jeitos, e responder uma sem a outra empurra
        quem lê a dividir valor por emenda na mão. São três números
        diferentes, e por isso são três campos com nome próprio em vez de um
        `quantidade` ambíguo:

        - `quantidade_registros`: linhas emenda x proposta. É o que a mart de
          parlamentares chama de `quantidade_emendas`, e é maior que o número
          de emendas quando uma emenda rega várias propostas.
        - `quantidade_emendas_distintas`: `chave_emenda` distintas.
        - `quantidade_propostas`: propostas distintas alcançadas.

        `municipios_alcancados` e `municipios_sem_desembolso` saem da MESMA
        origem que o ranking municipal por autor (`core.emendas_relacoes` +
        `mart.execucao_por_convenio`), para o total do cabeçalho nunca
        divergir da contagem de linhas que a outra rota devolve.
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
            # Warehouses anteriores à medida assinada não têm as colunas; sem
            # esta guarda a falha seria BinderException crua virando 500.
            # `chave_emenda` entra na lista porque as contagens dependem dela:
            # sem a checagem, um banco velho quebraria só ao pedir "quantas
            # emendas", com um 500 sem corpo.
            colunas = {
                linha[0]
                for linha in connection.execute(
                    "SELECT column_name FROM information_schema.columns "
                    "WHERE table_schema = 'core' AND table_name = 'emendas_relacoes' "
                    "AND column_name IN ('valor_emenda_assinada', 'chave_emenda')"
                ).fetchall()
            }
            faltando = {"valor_emenda_assinada", "chave_emenda"} - colunas
            if faltando:
                raise WarehouseUnavailable(
                    f"O warehouse não tem {', '.join(sorted(faltando))} em "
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
                    ),
                    -- Um município por linha, com a marca de "nenhum convênio
                    -- das propostas emendadas aqui tem desembolso registrado".
                    -- Mesma consulta do ranking municipal por autor.
                    municipios_do_autor AS (
                        SELECT r.cod_municipio_ibge,
                               coalesce(sum(d.valor_desembolsado), 0) = 0
                                   AS sem_desembolso_registrado
                        FROM core.emendas_relacoes r
                        LEFT JOIN desembolso_proposta d USING (id_proposta)
                        WHERE r.parlamentar_slug = ? AND {janela}
                        GROUP BY r.cod_municipio_ibge
                    ),
                    contagens AS (
                        SELECT count(*)::BIGINT AS quantidade_registros,
                               count(DISTINCT chave_emenda)::BIGINT
                                   AS quantidade_emendas_distintas,
                               count(DISTINCT id_proposta)::BIGINT
                                   AS quantidade_propostas,
                               min(ano_emenda) AS primeiro_ano,
                               max(ano_emenda) AS ultimo_ano
                        FROM core.emendas_relacoes
                        WHERE parlamentar_slug = ? AND {janela}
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
                            AS valor_desembolsado_uniao,
                        contagens.quantidade_registros,
                        contagens.quantidade_emendas_distintas,
                        contagens.quantidade_propostas,
                        contagens.primeiro_ano,
                        contagens.ultimo_ano,
                        (SELECT count(*)::BIGINT FROM municipios_do_autor)
                            AS municipios_alcancados,
                        (SELECT count(*)::BIGINT FROM municipios_do_autor
                         WHERE sem_desembolso_registrado)
                            AS municipios_sem_desembolso
                    FROM contagens
                    """,
                    [
                        slug, *params_janela,  # assinado_autor
                        slug, *params_janela,  # municipios_do_autor
                        slug, *params_janela,  # contagens
                        slug, *params_janela,  # valor_destinado
                    ],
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

    # ------------------------------------------------------------------ busca
    #
    # A busca é a única rota de emendas que devolve o GRÃO, e não um agregado:
    # uma linha por (emenda x proposta), que é onde `core.emendas_relacoes`
    # mora. Todo o resto do módulo soma; aqui a gente localiza.

    def _sql_linhas_de_emenda(self) -> str:
        """A CTE compartilhada por busca e detalhe: o grão emenda x proposta.

        Três decisões de dado estão cravadas aqui, e é de propósito que estejam
        num lugar só — busca e detalhe divergirem seria pior que qualquer uma
        delas estar errada:

        1. `estado_desembolso` tem TRÊS valores, não dois. "Proposta sem
           convênio" (3.381 registros no RS) e "convênio sem desembolso
           registrado" (3.116) são coisas diferentes, e nenhuma das duas é
           R$ 0,00. Por isso `valor_desembolsado_uniao` fica NULL nos dois
           casos: um zero com cara de dado afirmaria uma execução que ninguém
           apurou.

        2. O rateio é o MESMO de `emendas_execucao_parlamentar` — desembolso
           da proposta vezes a participação da linha nas emendas assinadas
           dela —, só que com o numerador no grão da emenda em vez do grão do
           autor. Conferido contra o warehouse do RS: a soma das linhas bate
           com o desembolso das propostas emendadas até o arredondamento.

        3. `rateio_estimado` marca quando esse rateio é de fato uma
           estimativa. A fonte só registra desembolso por CONVÊNIO, nunca por
           emenda: quando a proposta tem uma emenda só (17.966 dos 18.706
           registros no RS), o rateio é identidade e o número é o do convênio;
           quando tem mais de uma (740 registros), é repartição proporcional,
           e a tela precisa dizer isso.
        """
        return """
        WITH desembolso_proposta AS (
            SELECT id_proposta,
                   sum(valor_desembolsado_eventos) AS valor_desembolsado
            FROM mart.execucao_por_convenio
            GROUP BY id_proposta
        ),
        assinado_proposta AS (
            SELECT id_proposta,
                   sum(valor_emenda_assinada) AS valor_assinado_total,
                   count(*) AS registros_na_proposta
            FROM core.emendas_relacoes
            GROUP BY id_proposta
        ),
        linhas AS (
            SELECT r.registro_id,
                   r.chave_emenda,
                   r.numero_emenda,
                   r.codigo_programa_emenda,
                   r.ano_emenda,
                   r.id_proposta,
                   r.numero_proposta,
                   r.nome_parlamentar,
                   r.tipo_parlamentar,
                   r.parlamentar_slug,
                   a.partido,
                   a.origem_do_partido,
                   r.cod_municipio_ibge,
                   r.municipio_proponente,
                   r.nome_proponente,
                   r.identificador_proponente,
                   r.natureza_proponente,
                   r.abrangencia_territorial,
                   r.impositiva,
                   r.valor_emenda_assinada::DECIMAL(38, 2) AS valor_destinado,
                   p.situacao_proposta,
                   p.objeto_proposta,
                   c.numero_convenio,
                   c.situacao_convenio,
                   t.registros_na_proposta,
                   CASE
                       WHEN c.numero_convenio IS NULL THEN 'sem_convenio'
                       WHEN coalesce(d.valor_desembolsado, 0) = 0
                           THEN 'sem_desembolso'
                       ELSE 'com_desembolso'
                   END AS estado_desembolso,
                   CASE
                       WHEN c.numero_convenio IS NOT NULL
                            AND coalesce(d.valor_desembolsado, 0) > 0
                       THEN (d.valor_desembolsado * r.valor_emenda_assinada
                             / nullif(t.valor_assinado_total, 0))::DECIMAL(38, 2)
                   END AS valor_desembolsado_uniao,
                   coalesce(t.registros_na_proposta, 1) > 1 AS rateio_estimado
            FROM core.emendas_relacoes r
            JOIN core.emendas_atribuidas a
              ON a.id_proposta = r.id_proposta
             AND a.numero_emenda = r.numero_emenda
            JOIN core.propostas p ON p.id_proposta = r.id_proposta
            LEFT JOIN core.convenios c ON c.id_proposta = r.id_proposta
            LEFT JOIN desembolso_proposta d ON d.id_proposta = r.id_proposta
            LEFT JOIN assinado_proposta t ON t.id_proposta = r.id_proposta
        )
        """

    _busca_schema_ok: bool = False

    def _exigir_busca_de_emendas(self, connection: Any) -> None:
        """Guarda de esquema da busca, no mesmo espírito de `_exigir_emendas_por_ano`.

        A busca desce ao grão e por isso depende de MAIS coisa que os
        agregados: das colunas de identificação de `core.emendas_relacoes`
        (que só existem a partir da linhagem de autoria) e das tabelas de
        proposta e convênio para situação e desembolso. Contra um warehouse
        anterior, o DuckDB devolveria BinderException — 500 cru, que na tela
        vira "status 500" e não aponta para nada. Aqui vira 503 com a
        instrução exata, porque a causa não é indisponibilidade: é o banco ser
        mais velho que a API.
        """
        if self._busca_schema_ok:
            return
        tabelas_exigidas = {
            ("core", "emendas_relacoes"),
            ("core", "emendas_atribuidas"),
            ("core", "propostas"),
            ("core", "convenios"),
            ("mart", "execucao_por_convenio"),
        }
        presentes = {
            (linha[0], linha[1])
            for linha in connection.execute(
                "SELECT table_schema, table_name FROM information_schema.tables "
                "WHERE table_schema IN ('core', 'mart')"
            ).fetchall()
        }
        faltando_tabelas = tabelas_exigidas - presentes
        if faltando_tabelas:
            nomes = ", ".join(f"{schema}.{nome}" for schema, nome in sorted(faltando_tabelas))
            raise WarehouseUnavailable(
                f"A busca de emendas precisa de {nomes}, que este warehouse não tem. "
                "Reconstrua-o com a versão atual do acquario-data: rm -rf .../warehouse "
                "&& acquario-data build-warehouse transferegov --run-dir ... "
                "--production --update-current"
            )
        colunas_exigidas = {
            "registro_id",
            "chave_emenda",
            "numero_emenda",
            "codigo_programa_emenda",
            "numero_proposta",
            "identificador_proponente",
            "nome_proponente",
            "abrangencia_territorial",
            "natureza_proponente",
            "valor_emenda_assinada",
        }
        colunas = {
            linha[0]
            for linha in connection.execute(
                "SELECT column_name FROM information_schema.columns "
                "WHERE table_schema = 'core' AND table_name = 'emendas_relacoes'"
            ).fetchall()
        }
        faltando = colunas_exigidas - colunas
        if faltando:
            raise WarehouseUnavailable(
                f"core.emendas_relacoes não tem {', '.join(sorted(faltando))} — este "
                "warehouse é anterior à linhagem de autoria, e sem essas colunas a "
                "busca não consegue identificar uma emenda. Reconstrua-o com a versão "
                "atual do acquario-data (warehouse-autoria-v2 ou posterior)."
            )
        self._busca_schema_ok = True

    #: Rótulo em português de cada campo que a busca sabe reconhecer. Fica aqui
    #: e não na tela porque quem decide a leitura do termo é o motor: a tela só
    #: mostra o que ele declara ter entendido.
    ROTULO_DO_CAMPO = {
        "chave_emenda": "Chave da emenda",
        "numero_emenda": "Número da emenda",
        "codigo_programa_emenda": "Código do programa",
        "numero_proposta": "Número da proposta",
        "id_proposta": "Código da proposta",
        "numero_convenio": "Número do convênio",
        "cod_municipio_ibge": "Código IBGE do município",
        "identificador_proponente": "CNPJ do proponente",
        "registro_id": "Identificador do registro",
        # Campos de texto livre: cada um é uma leitura própria, para a linha
        # poder dizer por qual deles casou. Sem isso, procurar "pimenta"
        # devolvia 403 registros sem revelar que 1 deles é uma ponte sobre o
        # arroio homônimo, de outro autor — e o total se confundia com o da
        # candidatura, que difere dele por uma unidade.
        "municipio_proponente": "Município",
        "nome_proponente": "Proponente",
        "nome_parlamentar": "Parlamentar",
        "objeto_proposta": "Objeto da proposta",
    }

    def _candidatos_do_termo(self, termo: str) -> list[tuple[str, str, list[Any]]]:
        """Leituras POSSÍVEIS do termo, pelo formato. Quem decide é o dado.

        Devolve `(campo, predicado, params)`. A função não escolhe: ela
        propõe, e `emendas_busca` conta quantas linhas cada leitura casa e
        aplica TODAS as que casam alguma. É por isso que um número de 6 ou 7
        dígitos não vira silenciosamente "código da proposta": no RS, 304
        números de convênio coincidem com um id_proposta, e escolher um dos
        dois escondendo o outro faria a busca mentir sem avisar.

        A leitura por código IBGE também entra pelo dado, não por prefixo de
        UF cravado: o candidato é proposto e confirmado pela contagem, então
        a regra funciona igual em qualquer estado.
        """
        termo = termo.strip()
        if not termo:
            return []
        if "|" in termo:
            return [("chave_emenda", "chave_emenda = ?", [termo])]
        if re.fullmatch(r"\d+/\d{4}", termo):
            return [("numero_proposta", "numero_proposta = ?", [termo])]
        if re.fullmatch(r"[0-9a-fA-F]{32}", termo):
            return [("registro_id", "registro_id = ?", [termo.lower()])]
        if not termo.isdigit():
            return []
        por_tamanho: dict[int, list[str]] = {
            6: ["id_proposta", "numero_convenio"],
            7: ["cod_municipio_ibge", "id_proposta", "numero_convenio"],
            8: ["numero_emenda"],
            13: ["codigo_programa_emenda"],
            14: ["identificador_proponente"],
        }
        return [
            (campo, f"{campo} = ?", [termo])
            for campo in por_tamanho.get(len(termo), [])
        ]

    #: Busca por texto livre: os campos em que faz sentido procurar uma
    #: palavra. `strip_accents` dos dois lados porque 181 dos 497 municípios do
    #: RS têm acento no cadastro ("TRÊS PASSOS") e ninguém digita o circunflexo
    #: numa caixa de busca.
    _CAMPOS_TEXTO_LIVRE = (
        "municipio_proponente",
        "nome_proponente",
        "nome_parlamentar",
        "objeto_proposta",
    )

    def _predicado_texto_livre_por_campo(self, campo: str, termo: str) -> tuple[str, list[Any]]:
        alvo = f"%{termo.strip().casefold()}%"
        return (
            f"strip_accents(lower(coalesce({campo}, ''))) LIKE strip_accents(?)",
            [alvo],
        )

    def _filtros_da_busca(
        self,
        *,
        ano_min: int | None,
        ano_max: int | None,
        ibge_code: str | None,
        parlamentar: str | None,
        partido: str | None,
        tipo_parlamentar: str | None,
        situacao_proposta: str | None,
        situacao_convenio: str | None,
        abrangencia: str | None,
        natureza: str | None,
        desembolso: str | None,
        impositiva: bool | None,
        valor_min: float | None,
        valor_max: float | None,
    ) -> list[tuple[str, str, list[Any]]]:
        """As cláusulas de filtro, ROTULADAS pelo eixo a que pertencem.

        O rótulo existe para a faceta: contar quantos resultados cada valor de
        um eixo deixaria exige aplicar todos os filtros MENOS o daquele eixo —
        senão, escolher "PT" faria a contagem de todos os outros partidos cair
        para zero, e a lista viraria um beco sem saída em vez de um mapa das
        opções.
        """
        itens: list[tuple[str, str, list[Any]]] = []
        janela, params_janela = self._janela(ano_min, ano_max)
        itens.append(("ano", f"({janela})", params_janela))
        if ibge_code:
            itens.append(("municipio", "cod_municipio_ibge = ?", [ibge_code.strip()]))
        if parlamentar and parlamentar.strip():
            itens.append(
                ("parlamentar", "parlamentar_slug = ?", [_slug_parlamentar(parlamentar)])
            )
        if partido and partido.strip():
            itens.append(("partido", "partido = ?", [partido.strip().upper()]))
        if tipo_parlamentar and tipo_parlamentar.strip():
            itens.append(
                ("tipo_parlamentar", "tipo_parlamentar = ?", [tipo_parlamentar.strip().upper()])
            )
        if situacao_proposta and situacao_proposta.strip():
            itens.append(
                (
                    "situacao_proposta",
                    "lower(situacao_proposta) = ?",
                    [situacao_proposta.strip().casefold()],
                )
            )
        if situacao_convenio and situacao_convenio.strip():
            itens.append(
                (
                    "situacao_convenio",
                    "lower(coalesce(situacao_convenio, '')) = ?",
                    [situacao_convenio.strip().casefold()],
                )
            )
        if abrangencia and abrangencia.strip():
            itens.append(
                ("abrangencia", "abrangencia_territorial = ?", [abrangencia.strip()])
            )
        if natureza and natureza.strip():
            itens.append(("natureza", "natureza_proponente = ?", [natureza.strip()]))
        if desembolso and desembolso.strip():
            itens.append(("desembolso", "estado_desembolso = ?", [desembolso.strip()]))
        if impositiva is not None:
            itens.append(("impositiva", "impositiva = ?", [impositiva]))
        if valor_min is not None:
            itens.append(("valor", "valor_destinado >= ?", [valor_min]))
        if valor_max is not None:
            itens.append(("valor", "valor_destinado <= ?", [valor_max]))
        return itens

    @staticmethod
    def _onde(
        itens: list[tuple[str, str, list[Any]]], *, exceto: str | None = None
    ) -> tuple[str, list[Any]]:
        """Junta as cláusulas em um WHERE, opcionalmente pulando um eixo."""
        vivos = [item for item in itens if item[0] != exceto]
        if not vivos:
            return "true", []
        return (
            " AND ".join(clausula for _, clausula, _ in vivos),
            [valor for _, _, valores in vivos for valor in valores],
        )

    def emendas_busca(
        self,
        *,
        q: str | None = None,
        ano_min: int | None = None,
        ano_max: int | None = None,
        ibge_code: str | None = None,
        parlamentar: str | None = None,
        partido: str | None = None,
        tipo_parlamentar: str | None = None,
        situacao_proposta: str | None = None,
        situacao_convenio: str | None = None,
        abrangencia: str | None = None,
        natureza: str | None = None,
        desembolso: str | None = None,
        impositiva: bool | None = None,
        valor_min: float | None = None,
        valor_max: float | None = None,
        offset: int = 0,
        limit: int = 50,
        sort_by: str = "valor",
        order: Literal["asc", "desc"] = "desc",
    ) -> dict[str, Any]:
        """Localiza emendas no grão, com o termo lido pelo formato.

        A resposta declara COMO o termo foi lido (`termo.interpretacoes`, com
        a contagem de cada leitura) e cada linha declara por qual campo casou
        (`casou_por`). As duas coisas existem pela mesma razão: uma busca que
        decide sozinha entre "código da proposta" e "número do convênio", e
        não conta o que decidiu, devolve um resultado que ninguém consegue
        conferir.
        """
        if sort_by not in self.EMENDA_BUSCA_SORTS:
            raise WarehouseQueryError(f"Ordenação de busca inválida: {sort_by}")
        coluna = self.EMENDA_BUSCA_SORTS[sort_by]
        order_sql = "ASC" if order == "asc" else "DESC"
        termo = (q or "").strip()
        itens_filtro = self._filtros_da_busca(
            ano_min=ano_min,
            ano_max=ano_max,
            ibge_code=ibge_code,
            parlamentar=parlamentar,
            partido=partido,
            tipo_parlamentar=tipo_parlamentar,
            situacao_proposta=situacao_proposta,
            situacao_convenio=situacao_convenio,
            abrangencia=abrangencia,
            natureza=natureza,
            desembolso=desembolso,
            impositiva=impositiva,
            valor_min=valor_min,
            valor_max=valor_max,
        )
        base = self._sql_linhas_de_emenda()
        onde_filtros, params_filtros = self._onde(itens_filtro)

        with self.connection() as connection:
            self._exigir_emendas_por_ano(connection)
            self._exigir_busca_de_emendas(connection)

            # Quais leituras do termo o DADO confirma. Uma passada só sobre o
            # recorte já filtrado: contar leitura por leitura em consultas
            # separadas daria os mesmos números por mais tempo.
            def confirmar(
                candidatos: list[tuple[str, str, list[Any]]],
            ) -> tuple[list[tuple[str, str, list[Any]]], list[dict[str, Any]]]:
                if not candidatos:
                    return [], []
                colunas = ", ".join(
                    f"count(*) FILTER (WHERE {predicado}) AS leitura_{indice}"
                    for indice, (_, predicado, _) in enumerate(candidatos)
                )
                valores = [v for _, _, vs in candidatos for v in vs]
                contagens = connection.execute(
                    f"{base} SELECT {colunas} FROM linhas WHERE {onde_filtros}",
                    [*valores, *params_filtros],
                ).fetchone()
                vivos: list[tuple[str, str, list[Any]]] = []
                lidas: list[dict[str, Any]] = []
                for indice, candidato in enumerate(candidatos):
                    total_leitura = int(contagens[indice])
                    if total_leitura == 0:
                        continue
                    vivos.append(candidato)
                    lidas.append(
                        {
                            "campo": candidato[0],
                            "rotulo": self.ROTULO_DO_CAMPO.get(candidato[0], candidato[0]),
                            "total": total_leitura,
                        }
                    )
                return vivos, lidas

            aplicadas, interpretacoes = confirmar(
                self._candidatos_do_termo(termo) if termo else []
            )

            # Nenhuma leitura por formato casou (ou o termo nem tem formato de
            # identificador): cai para texto livre. É o caminho de "santa
            # maria", "hospital", "pimenta" — e também o de um número que
            # simplesmente não existe no cadastro, que assim ainda tem chance
            # de aparecer no objeto da proposta.
            #
            # Cada CAMPO de texto é uma leitura separada, e não um OR anônimo:
            # procurar "pimenta" tem de revelar que 402 registros casaram pelo
            # nome do parlamentar e 1 pelo objeto da proposta (uma ponte sobre
            # um arroio homônimo, de outro autor). Com o OR anônimo os dois
            # viravam um total só, e ele passava — perigosamente — pelo
            # número da candidatura, que difere dele por uma unidade.
            texto_livre = bool(termo) and not aplicadas
            if texto_livre:
                aplicadas, interpretacoes = confirmar(
                    [
                        (campo, *self._predicado_texto_livre_por_campo(campo, termo))
                        for campo in self._CAMPOS_TEXTO_LIVRE
                    ]
                )

            clausulas_termo = [predicado for _, predicado, _ in aplicadas]
            params_termo = [valor for _, _, valores in aplicadas for valor in valores]
            onde = onde_filtros
            if clausulas_termo:
                onde = f"{onde} AND ({' OR '.join(clausulas_termo)})"
            elif termo:
                # Termo digitado que NENHUMA leitura casou dentro do recorte.
                # Precisa virar "false", não "sem cláusula": sem isto, buscar
                # "20230001" com o filtro PDT devolvia as 1.519 emendas do PDT
                # inteiro — o termo sumia da consulta e o resultado parecia
                # uma busca bem-sucedida por outra coisa.
                onde = f"{onde} AND false"

            # `casou_por` só faz sentido quando há mais de uma leitura viva —
            # é a coluna que separa, na tela, a linha que veio por proposta da
            # que veio por convênio.
            if aplicadas:
                marcas = ", ".join(
                    f"CASE WHEN {predicado} THEN '{campo}' END"
                    for campo, predicado, _ in aplicadas
                )
                selecao_casou = (
                    f"list_filter([{marcas}], x -> x IS NOT NULL) AS casou_por"
                )
                params_casou = params_termo
            else:
                selecao_casou = "[]::VARCHAR[] AS casou_por"
                params_casou = []

            # As duas contagens saem da MESMA passada: registros (linhas
            # emenda x proposta) e emendas distintas. São números diferentes —
            # uma emenda que rega 15 propostas são 15 registros — e mostrar só
            # o primeiro faria "116 resultados" parecer 116 emendas.
            contagem = connection.execute(
                f"{base} SELECT count(*), count(DISTINCT chave_emenda) "
                f"FROM linhas WHERE {onde}",
                [*params_filtros, *params_termo],
            ).fetchone()
            total = int(contagem[0])
            emendas_distintas = int(contagem[1])

            # Candidatas: as emendas distintas que o termo casou, para o
            # usuário escolher qual quer. Só quando a busca foi por
            # IDENTIFICADOR — em texto livre ("hospital") a lista de chaves não
            # é uma escolha, é outro resultado.
            candidatas: list[dict[str, Any]] = []
            if aplicadas and not texto_livre and 2 <= emendas_distintas <= self.LIMITE_CANDIDATAS:
                candidatas = _rows(
                    connection.execute(
                        f"""
                        {base}
                        SELECT chave_emenda,
                               any_value(numero_emenda) AS numero_emenda,
                               any_value(codigo_programa_emenda)
                                   AS codigo_programa_emenda,
                               any_value(nome_parlamentar) AS nome_parlamentar,
                               any_value(tipo_parlamentar) AS tipo_parlamentar,
                               any_value(partido) AS partido,
                               min(ano_emenda) AS primeiro_ano,
                               max(ano_emenda) AS ultimo_ano,
                               count(*)::BIGINT AS quantidade_registros,
                               count(DISTINCT cod_municipio_ibge)::BIGINT
                                   AS quantidade_municipios,
                               sum(valor_destinado)::DECIMAL(38, 2)
                                   AS valor_destinado
                        FROM linhas WHERE {onde}
                        GROUP BY chave_emenda
                        ORDER BY valor_destinado DESC, chave_emenda ASC
                        """,
                        [*params_filtros, *params_termo],
                    )
                )
            items = _rows(
                connection.execute(
                    f"""
                    {base}
                    SELECT linhas.*, {selecao_casou}
                    FROM linhas WHERE {onde}
                    ORDER BY {coluna} {order_sql} NULLS LAST, registro_id ASC
                    LIMIT ? OFFSET ?
                    """,
                    [
                        *params_casou,
                        *params_filtros,
                        *params_termo,
                        limit,
                        offset,
                    ],
                )
            )
        return {
            "items": items,
            "total": total,
            "emendas_distintas": emendas_distintas,
            "candidatas": candidatas,
            "offset": offset,
            "limit": limit,
            "termo": {
                "texto": termo or None,
                "interpretacoes": interpretacoes,
                "texto_livre": texto_livre,
            },
            "teto_exportacao": self.TETO_EXPORTACAO_BUSCA,
            "criterio_rateio": "proporcional_emenda_assinada_por_proposta",
        }

    #: Eixos que a faceta conta, com a coluna e o rótulo em português.
    #:
    #: A ordem é a da tela. Município e proponente NÃO entram: são 497 e 1.181
    #: valores, e uma lista desse tamanho não é um filtro, é um segundo
    #: resultado — esses dois se alcançam pela caixa de busca.
    EIXOS_DE_FACETA: dict[str, tuple[str, str]] = {
        "desembolso": ("estado_desembolso", "Desembolso"),
        "tipo_parlamentar": ("tipo_parlamentar", "Tipo de autoria"),
        "abrangencia": ("abrangencia_territorial", "Abrangência"),
        "natureza": ("natureza_proponente", "Natureza do proponente"),
        "partido": ("partido", "Partido"),
        "situacao_proposta": ("situacao_proposta", "Situação da proposta"),
        "situacao_convenio": ("situacao_convenio", "Situação do convênio"),
        "ano": ("ano_emenda", "Ano"),
        "impositiva": ("impositiva", "Impositiva"),
    }

    #: Faixas de valor destinado, com os limites que a tela também aplica.
    #:
    #: Os cortes vêm da distribuição real: no RS, 15.030 das 18.706 emendas
    #: caem entre 100 e 500 mil, então uma faixa "acima de 5 milhões" isola de
    #: fato as grandes em vez de devolver metade da base.
    #:
    #: Os tetos terminam em `,99` de propósito. Com bandas fechadas nas duas
    #: pontas (`<= 100000` e `>= 100000`), uma emenda de exatamente
    #: R$ 100.000,00 contaria nas DUAS faixas, e a soma das contagens passava
    #: do total — foi o que aconteceu na primeira versão. Como os valores são
    #: DECIMAL(38,2), `99999.99` é o antecessor exato de `100000.00` e as
    #: bandas ficam disjuntas sem precisar de comparação exclusiva.
    #:
    #: Os limites saem na resposta da faceta para a tela reenviá-los como
    #: filtro: assim os cortes existem em UM lugar só, e mexer neles aqui não
    #: deixa a contagem discordando do resultado.
    FAIXAS_DE_VALOR: tuple[tuple[str, str, float | None, float | None], ...] = (
        ("ate-100k", "Até R$ 100 mil", None, 99999.99),
        ("100k-500k", "R$ 100 a 500 mil", 100000.0, 499999.99),
        ("500k-1mi", "R$ 500 mil a 1 milhão", 500000.0, 999999.99),
        ("1mi-5mi", "R$ 1 a 5 milhões", 1000000.0, 4999999.99),
        ("acima-5mi", "Acima de R$ 5 milhões", 5000000.0, None),
    )

    def emendas_facetas(
        self,
        *,
        q: str | None = None,
        ano_min: int | None = None,
        ano_max: int | None = None,
        ibge_code: str | None = None,
        parlamentar: str | None = None,
        partido: str | None = None,
        tipo_parlamentar: str | None = None,
        situacao_proposta: str | None = None,
        situacao_convenio: str | None = None,
        abrangencia: str | None = None,
        natureza: str | None = None,
        desembolso: str | None = None,
        impositiva: bool | None = None,
        valor_min: float | None = None,
        valor_max: float | None = None,
    ) -> dict[str, Any]:
        """Quantos resultados cada valor de cada eixo deixaria.

        É o que impede filtrar às cegas: em vez de descobrir que "Convênio
        Anulado" devolve zero DEPOIS de escolher, a contagem vem junto da
        opção. E cada eixo é contado com todos os filtros MENOS o dele
        próprio — senão escolher "PT" zeraria a contagem de todos os outros
        partidos e a lista viraria um beco sem saída.

        As faixas de valor saem no mesmo formato dos demais eixos, embora não
        sejam uma coluna: quem consome não deveria precisar saber que uma é
        `GROUP BY` e a outra é `count(*) FILTER`.
        """
        termo = (q or "").strip()
        itens_filtro = self._filtros_da_busca(
            ano_min=ano_min,
            ano_max=ano_max,
            ibge_code=ibge_code,
            parlamentar=parlamentar,
            partido=partido,
            tipo_parlamentar=tipo_parlamentar,
            situacao_proposta=situacao_proposta,
            situacao_convenio=situacao_convenio,
            abrangencia=abrangencia,
            natureza=natureza,
            desembolso=desembolso,
            impositiva=impositiva,
            valor_min=valor_min,
            valor_max=valor_max,
        )
        base = self._sql_linhas_de_emenda()
        with self.connection() as connection:
            self._exigir_emendas_por_ano(connection)
            self._exigir_busca_de_emendas(connection)

            # O termo é resolvido UMA vez, contra os filtros inteiros, e depois
            # entra em todas as contagens de faceta. Reinterpretá-lo por eixo
            # daria leituras diferentes na mesma tela.
            clausula_termo, params_termo = self._clausula_do_termo(
                connection, base, itens_filtro, termo
            )

            eixos: list[dict[str, Any]] = []
            for eixo, (coluna, rotulo) in self.EIXOS_DE_FACETA.items():
                onde, params = self._onde(itens_filtro, exceto=eixo)
                valores = _rows(
                    connection.execute(
                        f"""
                        {base}
                        SELECT {coluna} AS valor,
                               count(*)::BIGINT AS registros,
                               count(DISTINCT chave_emenda)::BIGINT AS emendas,
                               sum(valor_destinado)::DECIMAL(38, 2) AS valor_destinado
                        FROM linhas WHERE {onde}{clausula_termo}
                        GROUP BY {coluna}
                        ORDER BY registros DESC, valor ASC
                        """,
                        [*params, *params_termo],
                    )
                )
                eixos.append(
                    {
                        "eixo": eixo,
                        "rotulo": rotulo,
                        # Valores nulos viram string vazia com rótulo próprio
                        # na tela: "situação do convênio ausente" é um estado
                        # do dado, não uma linha a esconder.
                        "valores": [
                            {
                                "valor": (
                                    "" if item["valor"] is None else str(item["valor"])
                                ),
                                "registros": int(item["registros"]),
                                "emendas": int(item["emendas"]),
                                "valor_destinado": item["valor_destinado"],
                            }
                            for item in valores
                        ],
                    }
                )

            # Faixa de valor: mesmo formato, contagem por FILTER.
            onde_valor, params_valor = self._onde(itens_filtro, exceto="valor")
            colunas = ", ".join(
                f"count(*) FILTER (WHERE {self._predicado_faixa(faixa)}) AS f{indice}, "
                f"count(DISTINCT chave_emenda) FILTER "
                f"(WHERE {self._predicado_faixa(faixa)}) AS e{indice}"
                for indice, faixa in enumerate(self.FAIXAS_DE_VALOR)
            )
            linha_faixas = connection.execute(
                f"{base} SELECT {colunas} FROM linhas "
                f"WHERE {onde_valor}{clausula_termo}",
                [*params_valor, *params_termo],
            ).fetchone()

        eixos.append(
            {
                "eixo": "valor",
                "rotulo": "Faixa de valor destinado",
                "valores": [
                    {
                        "valor": faixa[0],
                        "rotulo": faixa[1],
                        # Os limites voltam com a contagem para a tela
                        # reenviá-los como filtro, em vez de manter uma cópia
                        # dos cortes que pode divergir desta.
                        "valor_min": faixa[2],
                        "valor_max": faixa[3],
                        "registros": int(linha_faixas[2 * indice]),
                        "emendas": int(linha_faixas[2 * indice + 1]),
                        "valor_destinado": None,
                    }
                    for indice, faixa in enumerate(self.FAIXAS_DE_VALOR)
                ],
            }
        )
        return {"eixos": eixos}

    @staticmethod
    def _predicado_faixa(faixa: tuple[str, str, float | None, float | None]) -> str:
        _, _, minimo, maximo = faixa
        partes = []
        if minimo is not None:
            partes.append(f"valor_destinado >= {minimo}")
        if maximo is not None:
            partes.append(f"valor_destinado <= {maximo}")
        return " AND ".join(partes) if partes else "true"

    def _clausula_do_termo(
        self,
        connection: Any,
        base: str,
        itens_filtro: list[tuple[str, str, list[Any]]],
        termo: str,
    ) -> tuple[str, list[Any]]:
        """O termo já resolvido, pronto para colar em qualquer WHERE.

        Devolve `(" AND (...)", params)` — string vazia quando não há termo, e
        `" AND false"` quando há termo e nenhuma leitura casa. O `false` é o
        que impede um termo sem resultado de simplesmente sumir da consulta e
        devolver o recorte inteiro como se a busca tivesse funcionado.
        """
        if not termo:
            return "", []
        onde_filtros, params_filtros = self._onde(itens_filtro)
        candidatos = self._candidatos_do_termo(termo)
        if not candidatos:
            candidatos = [
                (campo, *self._predicado_texto_livre_por_campo(campo, termo))
                for campo in self._CAMPOS_TEXTO_LIVRE
            ]
        colunas = ", ".join(
            f"count(*) FILTER (WHERE {predicado}) AS leitura_{indice}"
            for indice, (_, predicado, _) in enumerate(candidatos)
        )
        valores = [v for _, _, vs in candidatos for v in vs]
        contagens = connection.execute(
            f"{base} SELECT {colunas} FROM linhas WHERE {onde_filtros}",
            [*valores, *params_filtros],
        ).fetchone()
        vivos = [
            candidato
            for indice, candidato in enumerate(candidatos)
            if int(contagens[indice]) > 0
        ]
        if not vivos:
            # Mesma regra da busca: sem leitura viva, nenhuma linha casa.
            return " AND false", []
        clausula = " OR ".join(predicado for _, predicado, _ in vivos)
        return f" AND ({clausula})", [v for _, _, vs in vivos for v in vs]

    def emenda_detalhe(self, chave_emenda: str) -> dict[str, Any] | None:
        """Uma emenda inteira: cabeçalho, totais e as propostas que ela rega.

        O grão é `chave_emenda`, e não `numero_emenda`, porque só a chave
        identifica uma emenda: no RS há 1.428 números para 4.635 emendas, e o
        mesmo número reaparece em até 22 chaves e 14 anos. Quem chega aqui já
        escolheu na lista qual das chaves quer.

        Os três estados de desembolso viram três CONTAGENS, e o total sai como
        NULL — não zero — quando nenhuma proposta tem desembolso registrado.
        """
        chave = (chave_emenda or "").strip()
        if not chave:
            return None
        base = self._sql_linhas_de_emenda()
        with self.connection() as connection:
            self._exigir_emendas_por_ano(connection)
            self._exigir_busca_de_emendas(connection)
            cabecalho = _rows(
                connection.execute(
                    f"""
                    {base}
                    SELECT any_value(chave_emenda) AS chave_emenda,
                           any_value(numero_emenda) AS numero_emenda,
                           any_value(codigo_programa_emenda) AS codigo_programa_emenda,
                           any_value(nome_parlamentar) AS nome_parlamentar,
                           any_value(tipo_parlamentar) AS tipo_parlamentar,
                           any_value(parlamentar_slug) AS parlamentar_slug,
                           any_value(partido) AS partido,
                           any_value(origem_do_partido) AS origem_do_partido,
                           bool_or(impositiva) AS impositiva,
                           min(ano_emenda) AS primeiro_ano,
                           max(ano_emenda) AS ultimo_ano,
                           sum(valor_destinado)::DECIMAL(38, 2) AS valor_destinado,
                           -- NULL, e não zero, quando nenhuma proposta desta
                           -- emenda tem desembolso registrado: sum() de um
                           -- conjunto todo nulo já devolve NULL, e é isso que
                           -- a tela precisa receber para dizer "não há".
                           sum(valor_desembolsado_uniao)::DECIMAL(38, 2)
                               AS valor_desembolsado_uniao,
                           count(*)::BIGINT AS quantidade_registros,
                           count(DISTINCT id_proposta)::BIGINT AS quantidade_propostas,
                           count(DISTINCT cod_municipio_ibge)::BIGINT
                               AS quantidade_municipios,
                           count(*) FILTER (WHERE estado_desembolso = 'com_desembolso')
                               ::BIGINT AS registros_com_desembolso,
                           count(*) FILTER (WHERE estado_desembolso = 'sem_desembolso')
                               ::BIGINT AS registros_sem_desembolso,
                           count(*) FILTER (WHERE estado_desembolso = 'sem_convenio')
                               ::BIGINT AS registros_sem_convenio,
                           count(*) FILTER (WHERE rateio_estimado)::BIGINT
                               AS registros_rateio_estimado
                    FROM linhas WHERE chave_emenda = ?
                    """,
                    [chave],
                )
            )
            if not cabecalho or cabecalho[0]["quantidade_registros"] == 0:
                return None
            propostas = _rows(
                connection.execute(
                    f"""
                    {base}
                    SELECT * FROM linhas WHERE chave_emenda = ?
                    ORDER BY valor_destinado DESC, registro_id ASC
                    """,
                    [chave],
                )
            )
        return {
            **cabecalho[0],
            "propostas": propostas,
            "criterio_rateio": "proporcional_emenda_assinada_por_proposta",
        }

    #: Primeira legislatura federal inteira coberta pela série (2011-2014).
    #: Anos anteriores viram um bloco parcial próprio, rotulado como tal — o
    #: warehouse começa em 2010, que é o último ano da legislatura 2007-2010.
    PRIMEIRA_LEGISLATURA = 2011

    def _legislaturas(self, primeiro: int, ultimo: int) -> list[tuple[int, int]]:
        blocos: list[tuple[int, int]] = []
        if primeiro < self.PRIMEIRA_LEGISLATURA:
            blocos.append((primeiro, self.PRIMEIRA_LEGISLATURA - 1))
        ano = self.PRIMEIRA_LEGISLATURA
        while ano <= ultimo:
            blocos.append((ano, min(ano + 3, ultimo)))
            ano += 4
        return blocos

    def emendas_panorama_parlamentar(
        self,
        *,
        parlamentar: str,
        ano_min: int | None = None,
        ano_max: int | None = None,
    ) -> dict[str, Any] | None:
        """Tudo o que o warehouse sabe sobre as emendas de UM autor.

        Uma rota só, e não sete, porque os números desta guia se conferem uns
        contra os outros: o funil tem de fechar com o total, a soma dos
        municípios tem de fechar com o funil, e a série por ano também. Sete
        requisições independentes divergiriam no dia em que uma delas mudasse
        de janela sem as outras.

        Duas decisões de método ficam DECLARADAS na resposta, porque sem elas
        os percentuais não significam nada:

        - `taxas`: há DOIS denominadores possíveis, e os dois são verdadeiros
          sobre coisas diferentes. Sobre o destinado total, mede quanto do
          dinheiro assinado chegou a sair do cofre. Sobre o destinado que
          chegou a ter convênio com desembolso, mede se o que começou a ser
          pago foi pago. Na carga do RS, um mandato de 16 anos dá 67,7% e
          98,1% — e a distância entre os dois É o achado: o gargalo não é o
          convênio pagar pouco, é a proposta não virar convênio.
        - `recorte_municipal`: a taxa por município usa numerador E
          denominador sobre o MESMO conjunto — só as emendas ao poder público
          municipal. Entidade privada sediada no município, proponente
          estadual e consórcio regional ficam FORA, contados à parte em
          `fora_do_recorte`. Misturar os dois daria uma razão cujo numerador e
          denominador falam de universos diferentes.
        """
        slug = _slug_parlamentar(parlamentar)
        janela, params_janela = self._janela(ano_min, ano_max)
        base = self._sql_linhas_de_emenda()
        recorte = f"parlamentar_slug = ? AND {janela}"
        params = [slug, *params_janela]

        with self.connection() as connection:
            self._exigir_emendas_por_ano(connection)
            self._exigir_busca_de_emendas(connection)

            totais = _rows(
                connection.execute(
                    f"""
                    {base}
                    SELECT count(*)::BIGINT AS registros,
                           count(DISTINCT chave_emenda)::BIGINT AS emendas,
                           count(DISTINCT id_proposta)::BIGINT AS propostas,
                           count(DISTINCT cod_municipio_ibge)::BIGINT AS municipios,
                           any_value(nome_parlamentar) AS nome_parlamentar,
                           any_value(tipo_parlamentar) AS tipo_parlamentar,
                           any_value(partido) AS partido,
                           min(ano_emenda) AS primeiro_ano,
                           max(ano_emenda) AS ultimo_ano,
                           sum(valor_destinado)::DECIMAL(38, 2) AS valor_destinado,
                           sum(valor_desembolsado_uniao)::DECIMAL(38, 2)
                               AS valor_desembolsado_uniao,
                           count(*) FILTER (WHERE rateio_estimado)::BIGINT
                               AS registros_rateio_estimado
                    FROM linhas WHERE {recorte}
                    """,
                    params,
                )
            )
            if not totais or totais[0]["registros"] == 0:
                return None
            cabecalho = totais[0]

            funil = _rows(
                connection.execute(
                    f"""
                    {base}
                    SELECT estado_desembolso,
                           count(*)::BIGINT AS registros,
                           count(DISTINCT chave_emenda)::BIGINT AS emendas,
                           count(DISTINCT cod_municipio_ibge)::BIGINT AS municipios,
                           sum(valor_destinado)::DECIMAL(38, 2) AS valor_destinado,
                           sum(valor_desembolsado_uniao)::DECIMAL(38, 2)
                               AS valor_desembolsado_uniao
                    FROM linhas WHERE {recorte}
                    GROUP BY estado_desembolso
                    """,
                    params,
                )
            )

            por_ano = _rows(
                connection.execute(
                    f"""
                    {base}
                    SELECT ano_emenda,
                           count(*)::BIGINT AS registros,
                           count(DISTINCT chave_emenda)::BIGINT AS emendas,
                           count(DISTINCT cod_municipio_ibge)::BIGINT AS municipios,
                           sum(valor_destinado)::DECIMAL(38, 2) AS valor_destinado,
                           sum(valor_desembolsado_uniao)::DECIMAL(38, 2)
                               AS valor_desembolsado_uniao
                    FROM linhas WHERE {recorte}
                    GROUP BY ano_emenda ORDER BY ano_emenda
                    """,
                    params,
                )
            )

            municipios = _rows(
                connection.execute(
                    f"""
                    {base}
                    SELECT cod_municipio_ibge,
                           any_value(municipio_proponente) AS municipio_proponente,
                           count(*)::BIGINT AS registros,
                           count(DISTINCT chave_emenda)::BIGINT AS emendas,
                           count(DISTINCT ano_emenda)::BIGINT AS anos,
                           min(ano_emenda) AS primeiro_ano,
                           max(ano_emenda) AS ultimo_ano,
                           sum(valor_destinado)::DECIMAL(38, 2) AS valor_destinado,
                           sum(valor_desembolsado_uniao)::DECIMAL(38, 2)
                               AS valor_desembolsado_uniao,
                           -- Só do recorte municipal puro: é o par de números
                           -- com que a taxa por município pode ser calculada
                           -- sem misturar universos.
                           sum(valor_destinado) FILTER
                               (WHERE abrangencia_territorial = 'municipal')
                               ::DECIMAL(38, 2) AS destinado_municipal,
                           sum(valor_desembolsado_uniao) FILTER
                               (WHERE abrangencia_territorial = 'municipal')
                               ::DECIMAL(38, 2) AS desembolsado_municipal,
                           count(*) FILTER (WHERE estado_desembolso = 'sem_convenio')
                               ::BIGINT AS registros_sem_convenio,
                           count(*) FILTER (WHERE estado_desembolso = 'sem_desembolso')
                               ::BIGINT AS registros_sem_desembolso
                    FROM linhas WHERE {recorte}
                    GROUP BY cod_municipio_ibge
                    ORDER BY valor_destinado DESC
                    """,
                    params,
                )
            )

            por_abrangencia = _rows(
                connection.execute(
                    f"""
                    {base}
                    SELECT abrangencia_territorial,
                           any_value(natureza_proponente) AS natureza_exemplo,
                           count(*)::BIGINT AS registros,
                           count(DISTINCT cod_municipio_ibge)::BIGINT AS municipios,
                           sum(valor_destinado)::DECIMAL(38, 2) AS valor_destinado,
                           sum(valor_desembolsado_uniao)::DECIMAL(38, 2)
                               AS valor_desembolsado_uniao
                    FROM linhas WHERE {recorte}
                    GROUP BY abrangencia_territorial
                    ORDER BY valor_destinado DESC
                    """,
                    params,
                )
            )

            def por_situacao(coluna: str) -> list[dict[str, Any]]:
                return _rows(
                    connection.execute(
                        f"""
                        {base}
                        SELECT coalesce({coluna}, '') AS situacao,
                               count(*)::BIGINT AS registros,
                               count(DISTINCT chave_emenda)::BIGINT AS emendas,
                               sum(valor_destinado)::DECIMAL(38, 2) AS valor_destinado
                        FROM linhas WHERE {recorte}
                        GROUP BY 1 ORDER BY valor_destinado DESC
                        """,
                        params,
                    )
                )

            situacao_proposta = por_situacao("situacao_proposta")
            situacao_convenio = por_situacao("situacao_convenio")

            # Comparação com pares, POR LEGISLATURA. Sem controlar o tempo, um
            # mandato de 16 anos aparece na frente de um de 4 só por ter
            # existido mais — o que não diz nada sobre desempenho.
            pares: list[dict[str, Any]] = []
            if cabecalho["tipo_parlamentar"] == "INDIVIDUAL":
                extremos = connection.execute(
                    "SELECT min(ano_emenda), max(ano_emenda) FROM core.emendas_relacoes"
                ).fetchone()
                for inicio, fim in self._legislaturas(int(extremos[0]), int(extremos[1])):
                    linhas_bloco = connection.execute(
                        """
                        SELECT parlamentar_slug,
                               sum(valor_emenda_assinada)::DECIMAL(38, 2) AS valor
                        FROM core.emendas_relacoes
                        WHERE tipo_parlamentar = 'INDIVIDUAL'
                          AND ano_emenda BETWEEN ? AND ?
                        GROUP BY parlamentar_slug
                        ORDER BY valor DESC
                        """,
                        [inicio, fim],
                    ).fetchall()
                    if not linhas_bloco:
                        continue
                    valores = [linha[1] for linha in linhas_bloco]
                    slugs = [linha[0] for linha in linhas_bloco]
                    meio = len(valores) // 2
                    mediana = (
                        valores[meio]
                        if len(valores) % 2
                        else (valores[meio - 1] + valores[meio]) / 2
                    )
                    posicao = slugs.index(slug) + 1 if slug in slugs else None
                    pares.append(
                        {
                            "primeiro_ano": inicio,
                            "ultimo_ano": fim,
                            "autores": len(slugs),
                            "mediana": mediana,
                            "valor_destinado": (
                                valores[posicao - 1] if posicao else None
                            ),
                            "posicao": posicao,
                        }
                    )

        por_estado = {item["estado_desembolso"]: item for item in funil}
        com = por_estado.get("com_desembolso", {})
        destinado_total = cabecalho["valor_destinado"]
        destinado_com_desembolso = com.get("valor_destinado")
        desembolsado = cabecalho["valor_desembolsado_uniao"]

        def taxa(numerador: Any, denominador: Any) -> float | None:
            # Ausência não vira zero nem aqui: sem denominador não há taxa.
            if numerador is None or not denominador:
                return None
            return float(numerador) / float(denominador)

        destinado_municipal = sum(
            (item["destinado_municipal"] or 0) for item in municipios
        )
        desembolsado_municipal = sum(
            (item["desembolsado_municipal"] or 0) for item in municipios
        )
        municipios_do_recorte = [
            item for item in municipios if item["destinado_municipal"]
        ]

        return {
            "parlamentar": {
                "nome": cabecalho["nome_parlamentar"],
                "slug": slug,
                "tipo": cabecalho["tipo_parlamentar"],
                "partido": cabecalho["partido"],
            },
            "janela": {
                "ano_min": params_janela[0],
                "ano_max": ano_max,
                "primeiro_ano": cabecalho["primeiro_ano"],
                "ultimo_ano": cabecalho["ultimo_ano"],
            },
            "totais": {
                "registros": cabecalho["registros"],
                "emendas": cabecalho["emendas"],
                "propostas": cabecalho["propostas"],
                "municipios": cabecalho["municipios"],
                "valor_destinado": destinado_total,
                "valor_desembolsado_uniao": desembolsado,
                "registros_rateio_estimado": cabecalho["registros_rateio_estimado"],
            },
            "funil": funil,
            "taxas": {
                "sobre_destinado_total": taxa(desembolsado, destinado_total),
                "sobre_destinado_com_desembolso": taxa(
                    desembolsado, destinado_com_desembolso
                ),
                "destinado_com_desembolso": destinado_com_desembolso,
                "criterio_rateio": "proporcional_emenda_assinada_por_proposta",
            },
            "por_ano": por_ano,
            "municipios": municipios,
            "por_abrangencia": por_abrangencia,
            "recorte_municipal": {
                "criterio": "abrangencia_territorial = municipal (poder público municipal)",
                "municipios": len(municipios_do_recorte),
                "valor_destinado": destinado_municipal,
                "valor_desembolsado_uniao": desembolsado_municipal,
                "taxa": taxa(desembolsado_municipal, destinado_municipal),
                "fora_do_recorte": [
                    item
                    for item in por_abrangencia
                    if item["abrangencia_territorial"] != "municipal"
                ],
            },
            "situacao_proposta": situacao_proposta,
            "situacao_convenio": situacao_convenio,
            "pares": pares,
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
