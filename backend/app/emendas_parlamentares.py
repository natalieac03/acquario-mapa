from __future__ import annotations

import re
from dataclasses import dataclass
from collections.abc import Iterable
from typing import Any, Literal

from .transferegov import TransferegovWarehouse, WarehouseQueryError, _rows

"""Análise genérica de emendas POR PARLAMENTAR, sobre o warehouse Transferegov.

Nada aqui conhece nome de pessoa: o contrato é o `parlamentar_slug` que o
próprio warehouse grava em `core.emendas_relacoes`, e toda consulta recebe o
mesmo recorte (período, UF do proponente, tipo de autoria e métrica). É o que
permite ranking, perfil e comparação lerem números que fecham entre si.

Três decisões de dado sustentam o módulo, e estão escritas uma vez só, na
CTE de `_base()`:

1. **Agregar antes de juntar.** Convênio, desembolso e o peso da proposta são
   reduzidos a UMA linha por `id_proposta` antes do join com o grão da
   emenda. Sem isso, uma proposta com dois convênios (ou dois desembolsos)
   duplicaria a emenda e a soma passaria a mentir.
2. **Duas medidas de dinheiro, nunca somadas.** `valor_cadastrado` é a parcela
   registrada na proposta; `valor_assinado` é o campo de assinatura da
   emenda. A `metrica` escolhe qual delas é a base do rateio e do percentual
   de execução — e a resposta declara a escolha.
3. **Ausência não é zero.** Proposta sem convênio ou convênio sem desembolso
   deixam `desembolso_atribuido` NULO; só `valor_zero_confirmado` afirma um
   zero. O percentual sem denominador também é NULO.
"""

METRICAS: dict[str, str] = {
    "assinado": "valor_emenda_assinada",
    "cadastrado": "valor_cadastrado_proposta_emenda",
}

# Nomes que a interface usa; os demais valores aceitos são os próprios
# `tipo_parlamentar` do warehouse (INDIVIDUAL, COMISSAO, BANCADA, ...).
TIPOS_AUTORIA_ESPECIAIS = ("todos", "individual", "coletiva")

ORDENACOES: dict[str, str] = {
    "valor": "valor_base",
    "execucao": "percentual_execucao",
    "propostas": "propostas",
    "municipios": "municipios",
}

ORDENACOES_PROPOSTAS: dict[str, str] = {
    "ano": "ano_emenda",
    "valor": "valor_base",
    "cadastrado": "valor_cadastrado",
    "assinado": "valor_assinado",
    "desembolso": "desembolso_atribuido",
    "execucao": "percentual_execucao",
    "municipio": "municipio_proponente",
}

TETO_PROPOSTAS = 5000

REGRA_EXECUCAO = (
    "desembolso_atribuido / valor_base, onde desembolso_atribuido = desembolso "
    "do convênio x (valor_base da emenda / soma do valor_base de todas as "
    "emendas da proposta)"
)

ABRANGENCIAS = ("municipal", "sede_municipal", "regional", "estadual", "em_revisao")

_SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def slug_valido(slug: str) -> bool:
    return bool(slug) and len(slug) <= 120 and _SLUG.match(slug) is not None


#: Teto de slugs por consolidação. Não é limite técnico — é o ponto em que uma
#: "barra de resumo" deixa de resumir coisa alguma.
TETO_CONSOLIDADO = 60


def normalizar_slugs(slugs: Iterable[str], *, teto: int = TETO_CONSOLIDADO) -> list[str]:
    """Limpa, valida e DEDUPLICA a lista de slugs de uma seleção.

    Fica fora do método de consulta porque quem valida entrada é a fronteira da
    API: dentro do `_safe_call` um `ValueError` viraria 500, e pedir um slug
    malformado é erro de quem pede (422), não do warehouse.
    """
    limpos: list[str] = []
    for slug in slugs:
        limpo = (slug or "").strip().lower()
        if not limpo or limpo in limpos:
            continue
        if not slug_valido(limpo):
            raise ValueError(f"slug inválido: {slug}")
        limpos.append(limpo)
    if not limpos:
        raise ValueError("Informe ao menos um parlamentar.")
    if len(limpos) > teto:
        raise ValueError(
            f"A consolidação vai até {teto} parlamentares; foram pedidos {len(limpos)}."
        )
    return limpos


@dataclass(frozen=True)
class Recorte:
    """O recorte comum a TODAS as consultas do módulo."""

    ano_min: int | None = None
    ano_max: int | None = None
    uf: str | None = None
    tipo_autoria: str = "todos"
    metrica: str = "assinado"

    def validar(self) -> None:
        if self.metrica not in METRICAS:
            raise ValueError(f"metrica inválida: {self.metrica}")
        if self.ano_min is not None and self.ano_max is not None and self.ano_min > self.ano_max:
            raise ValueError("ano_min não pode ser maior que ano_max.")
        if self.uf is not None and not re.fullmatch(r"[A-Za-z]{2}", self.uf):
            raise ValueError("uf inválida.")

    def clausula(self, alias: str = "") -> tuple[str, list[Any]]:
        """WHERE parcial (sem `parlamentar_slug`), sempre na MESMA ordem."""
        prefixo = f"{alias}." if alias else ""
        partes: list[str] = ["1 = 1"]
        params: list[Any] = []
        if self.ano_min is not None:
            partes.append(f"{prefixo}ano_emenda >= ?")
            params.append(self.ano_min)
        if self.ano_max is not None:
            partes.append(f"{prefixo}ano_emenda <= ?")
            params.append(self.ano_max)
        if self.uf:
            partes.append(f"{prefixo}uf_proponente = ?")
            params.append(self.uf.upper())
        tipo = (self.tipo_autoria or "todos").strip()
        if tipo.lower() == "individual":
            partes.append(f"{prefixo}tipo_parlamentar = 'INDIVIDUAL'")
        elif tipo.lower() == "coletiva":
            partes.append(f"{prefixo}tipo_parlamentar <> 'INDIVIDUAL'")
        elif tipo.lower() != "todos":
            partes.append(f"upper({prefixo}tipo_parlamentar) = ?")
            params.append(tipo.upper())
        return " AND ".join(partes), params

    def declarado(self) -> dict[str, Any]:
        return {
            "ano_min": self.ano_min,
            "ano_max": self.ano_max,
            "uf": self.uf.upper() if self.uf else None,
            "tipo_autoria": (self.tipo_autoria or "todos").lower(),
            "metrica": self.metrica,
            "coluna_da_metrica": METRICAS[self.metrica],
            "regra_execucao": REGRA_EXECUCAO,
            "criterio_rateio": f"proporcional_{self.metrica}_por_proposta",
        }


class AnalisePorParlamentar:
    """Consultas por parlamentar, todas sobre a mesma CTE e o mesmo recorte."""

    def __init__(self, warehouse: TransferegovWarehouse):
        self.warehouse = warehouse

    # ------------------------------------------------------------ a CTE base

    @staticmethod
    def _base(metrica: str) -> str:
        coluna = METRICAS[metrica]
        return f"""
        WITH desembolso_proposta AS (
            -- UMA linha por proposta: convênio com vários desembolsos não
            -- pode multiplicar a emenda.
            SELECT id_proposta,
                   sum(valor_desembolsado_eventos) AS valor_desembolsado
            FROM mart.execucao_por_convenio
            GROUP BY id_proposta
        ),
        convenio_proposta AS (
            SELECT id_proposta,
                   count(*) AS convenios,
                   any_value(numero_convenio) AS numero_convenio,
                   any_value(situacao_convenio) AS situacao_convenio
            FROM core.convenios
            GROUP BY id_proposta
        ),
        peso_proposta AS (
            -- Denominador do rateio: a proposta INTEIRA (todos os autores,
            -- todos os anos). O cofinanciamento não muda com o recorte.
            SELECT id_proposta,
                   sum(coalesce({coluna}, 0)) AS base_total,
                   count(*) AS registros_na_proposta
            FROM core.emendas_relacoes
            GROUP BY id_proposta
        ),
        linhas AS (
            SELECT r.registro_id,
                   r.parlamentar_slug,
                   r.nome_parlamentar,
                   r.tipo_parlamentar,
                   a.partido,
                   a.origem_do_partido,
                   r.id_proposta,
                   r.numero_proposta,
                   r.chave_emenda,
                   r.numero_emenda,
                   r.ano_emenda,
                   r.impositiva,
                   r.cod_municipio_ibge,
                   r.municipio_proponente,
                   r.uf_proponente,
                   r.nome_proponente,
                   r.identificador_proponente,
                   r.natureza_proponente,
                   r.abrangencia_territorial,
                   r.valor_cadastrado_proposta_emenda::DECIMAL(38, 2) AS valor_cadastrado,
                   r.valor_cadastrado_invalido,
                   r.valor_emenda_assinada::DECIMAL(38, 2) AS valor_assinado,
                   r.valor_zero_confirmado,
                   r.{coluna}::DECIMAL(38, 2) AS valor_base,
                   p.situacao_proposta,
                   p.objeto_proposta,
                   c.numero_convenio,
                   c.situacao_convenio,
                   coalesce(t.registros_na_proposta, 1) > 1 AS rateio_estimado,
                   CASE
                       WHEN c.numero_convenio IS NULL THEN 'sem_convenio'
                       WHEN coalesce(d.valor_desembolsado, 0) = 0 THEN 'sem_desembolso'
                       ELSE 'com_desembolso'
                   END AS estado_desembolso,
                   CASE
                       WHEN c.numero_convenio IS NOT NULL
                            AND coalesce(d.valor_desembolsado, 0) > 0
                            AND r.{coluna} IS NOT NULL
                       THEN (d.valor_desembolsado * r.{coluna}
                             / nullif(t.base_total, 0))::DECIMAL(38, 2)
                   END AS desembolso_atribuido
            FROM core.emendas_relacoes r
            JOIN core.emendas_atribuidas a
              ON a.id_proposta = r.id_proposta
             AND a.numero_emenda = r.numero_emenda
            LEFT JOIN core.propostas p ON p.id_proposta = r.id_proposta
            LEFT JOIN convenio_proposta c ON c.id_proposta = r.id_proposta
            LEFT JOIN desembolso_proposta d ON d.id_proposta = r.id_proposta
            LEFT JOIN peso_proposta t ON t.id_proposta = r.id_proposta
        )
        """

    @staticmethod
    def _agregado_por_parlamentar(onde: str) -> str:
        """Uma linha por parlamentar, com o percentual e as contagens."""
        return f"""
        por_parlamentar AS (
            SELECT parlamentar_slug,
                   any_value(nome_parlamentar) AS nome_parlamentar,
                   any_value(tipo_parlamentar) AS tipo_parlamentar,
                   mode(partido) AS partido,
                   mode(origem_do_partido) AS origem_do_partido,
                   any_value(uf_proponente) AS uf_proponente,
                   count(*)::BIGINT AS registros,
                   count(DISTINCT chave_emenda)::BIGINT AS emendas,
                   count(DISTINCT id_proposta)::BIGINT AS propostas,
                   count(DISTINCT cod_municipio_ibge)
                       FILTER (WHERE abrangencia_territorial = 'municipal')::BIGINT
                       AS municipios,
                   count(DISTINCT cod_municipio_ibge)::BIGINT AS municipios_com_registro,
                   sum(valor_cadastrado)::DECIMAL(38, 2) AS valor_cadastrado,
                   sum(valor_assinado)::DECIMAL(38, 2) AS valor_assinado,
                   sum(valor_base)::DECIMAL(38, 2) AS valor_base,
                   sum(desembolso_atribuido)::DECIMAL(38, 2) AS desembolso_atribuido,
                   count(*) FILTER (WHERE valor_zero_confirmado)::BIGINT
                       AS registros_zero_confirmado,
                   count(*) FILTER (WHERE valor_cadastrado_invalido)::BIGINT
                       AS registros_cadastrado_invalido,
                   count(*) FILTER (WHERE rateio_estimado)::BIGINT
                       AS registros_rateio_estimado,
                   count(*) FILTER (WHERE estado_desembolso = 'sem_convenio')::BIGINT
                       AS registros_sem_convenio,
                   count(*) FILTER (WHERE estado_desembolso = 'sem_desembolso')::BIGINT
                       AS registros_sem_desembolso,
                   min(ano_emenda) AS primeiro_ano,
                   max(ano_emenda) AS ultimo_ano
            FROM linhas
            WHERE {onde} AND parlamentar_slug <> ''
            GROUP BY parlamentar_slug
        ),
        classificado AS (
            SELECT *,
                   CASE WHEN desembolso_atribuido IS NULL OR coalesce(valor_base, 0) = 0
                        THEN NULL
                        ELSE desembolso_atribuido / valor_base
                   END AS percentual_execucao
            FROM por_parlamentar
        )
        """

    def _conexao(self):
        return self.warehouse.connection()

    def _preparar(self, connection: Any) -> None:
        self.warehouse._exigir_emendas_por_ano(connection)
        self.warehouse._exigir_busca_de_emendas(connection)

    # ------------------------------------------------------------ metadados

    def _fonte(self, connection: Any) -> dict[str, Any]:
        fonte: dict[str, Any] = {
            "sistema": "Transferegov/SICONV",
            "run_id": None,
            "construido_em": None,
            "data_carga": None,
        }
        try:
            linha = connection.execute(
                "SELECT run_id, built_at_utc FROM warehouse.build_info LIMIT 1"
            ).fetchone()
            if linha:
                fonte["run_id"], fonte["construido_em"] = linha[0], linha[1]
        except Exception:  # noqa: BLE001 — metadado opcional
            pass
        try:
            linha = connection.execute(
                "SELECT data_carga FROM source.data_carga_siconv LIMIT 1"
            ).fetchone()
            if linha:
                fonte["data_carga"] = linha[0]
        except Exception:  # noqa: BLE001
            pass
        return fonte

    def filtros(self, recorte: Recorte) -> dict[str, Any]:
        """As opções que o dado oferece: partidos, tipos, UFs e anos."""
        recorte.validar()
        onde, params = recorte.clausula()
        base = self._base(recorte.metrica)
        with self._conexao() as connection:
            self._preparar(connection)
            partidos = _rows(
                connection.execute(
                    f"""{base}
                    SELECT partido, count(DISTINCT parlamentar_slug)::BIGINT AS parlamentares,
                           count(*)::BIGINT AS registros
                    FROM linhas WHERE {onde} AND parlamentar_slug <> ''
                    GROUP BY partido ORDER BY parlamentares DESC, partido
                    """,
                    params,
                )
            )
            tipos = _rows(
                connection.execute(
                    f"""{base}
                    SELECT tipo_parlamentar, count(DISTINCT parlamentar_slug)::BIGINT AS parlamentares,
                           count(*)::BIGINT AS registros
                    FROM linhas WHERE parlamentar_slug <> ''
                    GROUP BY tipo_parlamentar ORDER BY parlamentares DESC
                    """
                )
            )
            ufs = _rows(
                connection.execute(
                    f"""{base}
                    SELECT uf_proponente AS uf, count(*)::BIGINT AS registros
                    FROM linhas GROUP BY uf_proponente ORDER BY uf
                    """
                )
            )
            anos = connection.execute(
                f"{base} SELECT min(ano_emenda), max(ano_emenda) FROM linhas"
            ).fetchone()
            sem_autor = connection.execute(
                f"{base} SELECT count(*), coalesce(sum(valor_base), 0) FROM linhas WHERE parlamentar_slug = ''"
            ).fetchone()
            fonte = self._fonte(connection)
        return {
            "partidos": partidos,
            "tipos_parlamentar": tipos,
            "ufs": ufs,
            "anos": {"min": anos[0], "max": anos[1]},
            "registros_sem_autor": {"registros": int(sem_autor[0]), "valor_base": sem_autor[1]},
            "metricas": list(METRICAS),
            "ordenacoes": list(ORDENACOES),
            "tipos_autoria": list(TIPOS_AUTORIA_ESPECIAIS),
            "abrangencias": list(ABRANGENCIAS),
            "criterios": recorte.declarado(),
            "fonte": fonte,
        }

    # ------------------------------------------------------------ ranking

    def _medias(self, connection: Any, base: str, agregado: str, params: list[Any]) -> dict[str, Any]:
        linha = _rows(
            connection.execute(
                f"""{base}, {agregado}
                SELECT count(*)::BIGINT AS parlamentares,
                       avg(valor_cadastrado)::DECIMAL(38, 2) AS valor_cadastrado,
                       avg(valor_assinado)::DECIMAL(38, 2) AS valor_assinado,
                       avg(valor_base)::DECIMAL(38, 2) AS valor_base,
                       median(valor_base)::DECIMAL(38, 2) AS mediana_valor_base,
                       avg(desembolso_atribuido)::DECIMAL(38, 2) AS desembolso_atribuido,
                       avg(percentual_execucao) AS percentual_execucao,
                       median(percentual_execucao) AS mediana_percentual_execucao,
                       avg(propostas) AS propostas,
                       avg(municipios) AS municipios
                FROM classificado
                """,
                params,
            )
        )
        return linha[0] if linha else {}

    def ranking(
        self,
        recorte: Recorte,
        *,
        q: str | None = None,
        partido: str | None = None,
        ordenar: str = "valor",
        order: Literal["asc", "desc"] = "desc",
        offset: int = 0,
        limit: int = 50,
    ) -> dict[str, Any]:
        recorte.validar()
        if ordenar not in ORDENACOES:
            raise ValueError(f"ordenar inválido: {ordenar}")
        onde, params = recorte.clausula()
        base = self._base(recorte.metrica)
        agregado = self._agregado_por_parlamentar(onde)
        coluna = ORDENACOES[ordenar]
        filtros = ["1 = 1"]
        params_filtro: list[Any] = []
        if q and q.strip():
            filtros.append("strip_accents(lower(nome_parlamentar)) LIKE ?")
            params_filtro.append(f"%{_normalizar(q)}%")
        if partido and partido.strip():
            filtros.append("upper(partido) = ?")
            params_filtro.append(partido.strip().upper())
        filtro = " AND ".join(filtros)
        # A posição é calculada sobre o recorte INTEIRO (antes da busca por
        # nome e da página): procurar "silva" não pode fazer alguém subir no
        # ranking. `order` só muda a leitura da lista, nunca a posição.
        ranqueado = f"""
        ranqueado AS (
            SELECT *,
                   row_number() OVER (
                       ORDER BY {coluna} DESC NULLS LAST, nome_parlamentar
                   )::BIGINT AS posicao
            FROM classificado
        )
        """
        # `order=desc` é "maior primeiro", que em posição é 1, 2, 3...
        order_sql = "DESC" if order == "asc" else "ASC"
        with self._conexao() as connection:
            self._preparar(connection)
            total = int(
                connection.execute(
                    f"{base}, {agregado}, {ranqueado} SELECT count(*) FROM ranqueado WHERE {filtro}",
                    [*params, *params_filtro],
                ).fetchone()[0]
            )
            items = _rows(
                connection.execute(
                    f"""{base}, {agregado}, {ranqueado}
                    SELECT * FROM ranqueado WHERE {filtro}
                    ORDER BY posicao {order_sql}
                    LIMIT ? OFFSET ?
                    """,
                    [*params, *params_filtro, limit, offset],
                )
            )
            medias = self._medias(connection, base, agregado, params)
        return {
            "items": items,
            "total": total,
            "offset": offset,
            "limit": limit,
            "ordenar": ordenar,
            "order": order,
            "medias": medias,
            "criterios": recorte.declarado(),
        }

    # ------------------------------------------------------------ perfil

    def _identidade(self, connection: Any, base: str, slug: str) -> dict[str, Any] | None:
        """Quem é o slug, SEM recorte temporal: existe no banco ou não."""
        linhas = _rows(
            connection.execute(
                f"""{base}
                SELECT any_value(nome_parlamentar) AS nome,
                       any_value(tipo_parlamentar) AS tipo,
                       mode(partido) AS partido,
                       mode(origem_do_partido) AS origem_do_partido,
                       any_value(uf_proponente) AS uf,
                       min(ano_emenda) AS primeiro_ano_no_banco,
                       max(ano_emenda) AS ultimo_ano_no_banco,
                       count(*)::BIGINT AS registros_no_banco
                FROM linhas WHERE parlamentar_slug = ?
                """,
                [slug],
            )
        )
        if not linhas or not linhas[0]["registros_no_banco"]:
            return None
        return {"slug": slug, **linhas[0]}

    def _posicao(
        self, connection: Any, base: str, recorte: Recorte, slug: str, ordenar: str,
        *, so_individuais: bool,
    ) -> dict[str, Any] | None:
        sub = Recorte(
            ano_min=recorte.ano_min, ano_max=recorte.ano_max, uf=recorte.uf,
            tipo_autoria="individual" if so_individuais else recorte.tipo_autoria,
            metrica=recorte.metrica,
        )
        onde, params = sub.clausula()
        agregado = self._agregado_por_parlamentar(onde)
        coluna = ORDENACOES[ordenar]
        linha = connection.execute(
            f"""{base}, {agregado},
            ranqueado AS (
                SELECT parlamentar_slug,
                       row_number() OVER (
                           ORDER BY {coluna} DESC NULLS LAST, nome_parlamentar
                       )::BIGINT AS posicao,
                       count(*) OVER ()::BIGINT AS total
                FROM classificado
            )
            SELECT posicao, total FROM ranqueado WHERE parlamentar_slug = ?
            """,
            [*params, slug],
        ).fetchone()
        if linha is None:
            return None
        return {"posicao": int(linha[0]), "total": int(linha[1]), "ordenar": ordenar}

    def resumo(self, slug: str, recorte: Recorte, *, ordenar: str = "valor") -> dict[str, Any] | None:
        recorte.validar()
        if ordenar not in ORDENACOES:
            raise ValueError(f"ordenar inválido: {ordenar}")
        onde, params = recorte.clausula()
        base = self._base(recorte.metrica)
        agregado = self._agregado_por_parlamentar(onde)
        with self._conexao() as connection:
            self._preparar(connection)
            identidade = self._identidade(connection, base, slug)
            if identidade is None:
                return None
            totais = _rows(
                connection.execute(
                    f"{base}, {agregado} SELECT * FROM classificado WHERE parlamentar_slug = ?",
                    [*params, slug],
                )
            )
            medias = self._medias(connection, base, agregado, params)
            fonte = self._fonte(connection)
            if totais:
                posicoes = {
                    "geral": self._posicao(
                        connection, base, recorte, slug, ordenar, so_individuais=False
                    ),
                    "individuais": (
                        self._posicao(
                            connection, base, recorte, slug, ordenar, so_individuais=True
                        )
                        if identidade["tipo"] == "INDIVIDUAL"
                        else None
                    ),
                }
            else:
                posicoes = {"geral": None, "individuais": None}
        totais_do_periodo = totais[0] if totais else None
        return {
            "parlamentar": identidade,
            "sem_dados_no_periodo": totais_do_periodo is None,
            "totais": totais_do_periodo,
            "posicoes": posicoes,
            "medias": medias,
            "criterios": recorte.declarado(),
            "fonte": fonte,
        }

    def municipios(self, slug: str, recorte: Recorte) -> dict[str, Any] | None:
        recorte.validar()
        onde, params = recorte.clausula()
        base = self._base(recorte.metrica)
        with self._conexao() as connection:
            self._preparar(connection)
            if self._identidade(connection, base, slug) is None:
                return None
            grupos = _rows(
                connection.execute(
                    f"""{base},
                    agrupado AS (
                        SELECT abrangencia_territorial,
                               cod_municipio_ibge,
                               any_value(municipio_proponente) AS municipio_proponente,
                               string_agg(DISTINCT nome_proponente, ' · ') AS proponentes,
                               count(*)::BIGINT AS registros,
                               count(DISTINCT chave_emenda)::BIGINT AS emendas,
                               count(DISTINCT id_proposta)::BIGINT AS propostas,
                               sum(valor_cadastrado)::DECIMAL(38, 2) AS valor_cadastrado,
                               sum(valor_assinado)::DECIMAL(38, 2) AS valor_assinado,
                               sum(valor_base)::DECIMAL(38, 2) AS valor_base,
                               sum(desembolso_atribuido)::DECIMAL(38, 2) AS desembolso_atribuido,
                               count(*) FILTER (WHERE valor_zero_confirmado)::BIGINT
                                   AS registros_zero_confirmado,
                               count(*) FILTER (WHERE estado_desembolso = 'sem_convenio')::BIGINT
                                   AS registros_sem_convenio,
                               count(*) FILTER (WHERE estado_desembolso = 'sem_desembolso')::BIGINT
                                   AS registros_sem_desembolso
                        FROM linhas
                        WHERE {onde} AND parlamentar_slug = ?
                        GROUP BY abrangencia_territorial, cod_municipio_ibge
                    )
                    SELECT *,
                           CASE WHEN desembolso_atribuido IS NULL OR coalesce(valor_base, 0) = 0
                                THEN NULL ELSE desembolso_atribuido / valor_base
                           END AS percentual_execucao,
                           CASE WHEN abrangencia_territorial = 'municipal'
                                THEN row_number() OVER (
                                    PARTITION BY abrangencia_territorial = 'municipal'
                                    ORDER BY valor_base DESC NULLS LAST, municipio_proponente
                                )
                           END::BIGINT AS posicao
                    FROM agrupado
                    ORDER BY valor_base DESC NULLS LAST, municipio_proponente
                    """,
                    [*params, slug],
                )
            )
            por_abrangencia = _rows(
                connection.execute(
                    f"""{base}
                    SELECT abrangencia_territorial,
                           count(*)::BIGINT AS registros,
                           count(DISTINCT cod_municipio_ibge)::BIGINT AS municipios,
                           sum(valor_cadastrado)::DECIMAL(38, 2) AS valor_cadastrado,
                           sum(valor_assinado)::DECIMAL(38, 2) AS valor_assinado,
                           sum(valor_base)::DECIMAL(38, 2) AS valor_base,
                           sum(desembolso_atribuido)::DECIMAL(38, 2) AS desembolso_atribuido
                    FROM linhas WHERE {onde} AND parlamentar_slug = ?
                    GROUP BY abrangencia_territorial
                    ORDER BY valor_base DESC NULLS LAST
                    """,
                    [*params, slug],
                )
            )
        municipais = [g for g in grupos if g["abrangencia_territorial"] == "municipal"]
        outros: dict[str, list[dict[str, Any]]] = {
            chave: [g for g in grupos if g["abrangencia_territorial"] == chave]
            for chave in ABRANGENCIAS
            if chave != "municipal"
        }
        # Abrangência desconhecida (futuro do warehouse) não some: vai para
        # a revisão, que é o balde honesto para "não sei onde entra".
        conhecidas = set(ABRANGENCIAS)
        for g in grupos:
            if g["abrangencia_territorial"] not in conhecidas:
                outros["em_revisao"].append(g)
        return {
            "municipais": municipais,
            "outros": outros,
            "por_abrangencia": por_abrangencia,
            "criterio": (
                "O ranking municipal contém só registros com abrangencia_territorial = "
                "'municipal' (proponente é o poder público do município). Registros de "
                "sede municipal, regionais, estaduais e em revisão aparecem à parte e "
                "NÃO são atribuídos ao município-sede do proponente."
            ),
            "criterios": recorte.declarado(),
        }

    def evolucao(self, slug: str, recorte: Recorte) -> dict[str, Any] | None:
        recorte.validar()
        onde, params = recorte.clausula()
        base = self._base(recorte.metrica)
        with self._conexao() as connection:
            self._preparar(connection)
            if self._identidade(connection, base, slug) is None:
                return None
            anos = _rows(
                connection.execute(
                    f"""{base}
                    SELECT ano_emenda,
                           count(*)::BIGINT AS registros,
                           count(DISTINCT chave_emenda)::BIGINT AS emendas,
                           count(DISTINCT id_proposta)::BIGINT AS propostas,
                           count(DISTINCT cod_municipio_ibge)
                               FILTER (WHERE abrangencia_territorial = 'municipal')::BIGINT
                               AS municipios,
                           sum(valor_cadastrado)::DECIMAL(38, 2) AS valor_cadastrado,
                           sum(valor_assinado)::DECIMAL(38, 2) AS valor_assinado,
                           sum(valor_base)::DECIMAL(38, 2) AS valor_base,
                           sum(desembolso_atribuido)::DECIMAL(38, 2) AS desembolso_atribuido
                    FROM linhas WHERE {onde} AND parlamentar_slug = ?
                    GROUP BY ano_emenda ORDER BY ano_emenda
                    """,
                    [*params, slug],
                )
            )
        for ano in anos:
            base_ano = ano["valor_base"]
            desembolso = ano["desembolso_atribuido"]
            ano["percentual_execucao"] = (
                None if desembolso is None or not base_ano else float(desembolso) / float(base_ano)
            )
        return {"anos": anos, "criterios": recorte.declarado()}

    def propostas(
        self,
        slug: str,
        recorte: Recorte,
        *,
        q: str | None = None,
        ibge_code: str | None = None,
        abrangencia: str | None = None,
        situacao_convenio: str | None = None,
        desembolso: str | None = None,
        ordenar: str = "valor",
        order: Literal["asc", "desc"] = "desc",
        offset: int = 0,
        limit: int = 50,
    ) -> dict[str, Any] | None:
        recorte.validar()
        if ordenar not in ORDENACOES_PROPOSTAS:
            raise ValueError(f"ordenar inválido: {ordenar}")
        if limit > TETO_PROPOSTAS:
            raise ValueError(f"limit acima do teto de {TETO_PROPOSTAS}.")
        onde, params = recorte.clausula()
        base = self._base(recorte.metrica)
        filtros = [onde, "parlamentar_slug = ?"]
        params = [*params, slug]
        if q and q.strip():
            termo = f"%{_normalizar(q)}%"
            filtros.append(
                "(strip_accents(lower(coalesce(municipio_proponente, ''))) LIKE ? OR "
                "strip_accents(lower(coalesce(nome_proponente, ''))) LIKE ? OR "
                "coalesce(numero_proposta, '') LIKE ? OR coalesce(numero_emenda, '') LIKE ? OR "
                "strip_accents(lower(coalesce(objeto_proposta, ''))) LIKE ?)"
            )
            params.extend([termo, termo, termo, termo, termo])
        if ibge_code:
            filtros.append("cod_municipio_ibge = ?")
            params.append(ibge_code)
        if abrangencia:
            filtros.append("abrangencia_territorial = ?")
            params.append(abrangencia)
        if situacao_convenio:
            filtros.append("coalesce(situacao_convenio, '') = ?")
            params.append(situacao_convenio)
        if desembolso:
            filtros.append("estado_desembolso = ?")
            params.append(desembolso)
        where = " AND ".join(filtros)
        coluna = ORDENACOES_PROPOSTAS[ordenar]
        order_sql = "ASC" if order == "asc" else "DESC"
        with self._conexao() as connection:
            self._preparar(connection)
            if self._identidade(connection, base, slug) is None:
                return None
            total = int(
                connection.execute(
                    f"{base} SELECT count(*) FROM linhas WHERE {where}", params
                ).fetchone()[0]
            )
            items = _rows(
                connection.execute(
                    f"""{base},
                    detalhe AS (
                        SELECT *,
                               CASE WHEN desembolso_atribuido IS NULL OR coalesce(valor_base, 0) = 0
                                    THEN NULL ELSE desembolso_atribuido / valor_base
                               END AS percentual_execucao
                        FROM linhas WHERE {where}
                    )
                    SELECT registro_id, ano_emenda, id_proposta, numero_proposta,
                           chave_emenda, numero_emenda, impositiva,
                           cod_municipio_ibge, municipio_proponente, uf_proponente,
                           nome_proponente, natureza_proponente, abrangencia_territorial,
                           valor_cadastrado, valor_cadastrado_invalido, valor_assinado,
                           valor_base, valor_zero_confirmado, desembolso_atribuido,
                           percentual_execucao, estado_desembolso, rateio_estimado,
                           situacao_proposta, numero_convenio, situacao_convenio,
                           objeto_proposta, tipo_parlamentar
                    FROM detalhe
                    ORDER BY {coluna} {order_sql} NULLS LAST, ano_emenda DESC, registro_id
                    LIMIT ? OFFSET ?
                    """,
                    [*params, limit, offset],
                )
            )
            situacoes = _rows(
                connection.execute(
                    f"""{base}
                    SELECT coalesce(situacao_convenio, '') AS situacao, count(*)::BIGINT AS registros
                    FROM linhas WHERE {onde} AND parlamentar_slug = ?
                    GROUP BY 1 ORDER BY registros DESC
                    """,
                    [*recorte.clausula()[1], slug],
                )
            )
        return {
            "items": items,
            "total": total,
            "offset": offset,
            "limit": limit,
            "teto_exportacao": TETO_PROPOSTAS,
            "situacoes_convenio": situacoes,
            "criterios": recorte.declarado(),
        }

    def autoria(self, slug: str, recorte: Recorte) -> dict[str, Any] | None:
        """Autoria direta versus emendas coletivas nas MESMAS propostas.

        A fonte (siconv_emenda) registra um autor por emenda e NENHUM campo
        de apoiador ou solicitante. O que dá para afirmar sobre "apoio" é
        mais modesto, e a resposta diz isso: emendas de comissão ou bancada
        que caíram em propostas que este parlamentar também emendou. As duas
        somas nunca se misturam.
        """
        recorte.validar()
        onde, params = recorte.clausula()
        base = self._base(recorte.metrica)
        colunas = """
            count(*)::BIGINT AS registros,
            count(DISTINCT chave_emenda)::BIGINT AS emendas,
            count(DISTINCT id_proposta)::BIGINT AS propostas,
            count(DISTINCT cod_municipio_ibge)
                FILTER (WHERE abrangencia_territorial = 'municipal')::BIGINT AS municipios,
            sum(valor_cadastrado)::DECIMAL(38, 2) AS valor_cadastrado,
            sum(valor_assinado)::DECIMAL(38, 2) AS valor_assinado,
            sum(valor_base)::DECIMAL(38, 2) AS valor_base,
            sum(desembolso_atribuido)::DECIMAL(38, 2) AS desembolso_atribuido
        """
        with self._conexao() as connection:
            self._preparar(connection)
            if self._identidade(connection, base, slug) is None:
                return None
            direta = _rows(
                connection.execute(
                    f"""{base}
                    SELECT tipo_parlamentar, {colunas}
                    FROM linhas WHERE {onde} AND parlamentar_slug = ?
                    GROUP BY tipo_parlamentar ORDER BY valor_base DESC NULLS LAST
                    """,
                    [*params, slug],
                )
            )
            # Só o PERÍODO e a UF recortam as coletivas — o tipo de autoria
            # não, porque a pergunta aqui é justamente "o que é coletivo".
            periodo = Recorte(
                ano_min=recorte.ano_min, ano_max=recorte.ano_max, uf=recorte.uf,
                tipo_autoria="todos", metrica=recorte.metrica,
            )
            onde_periodo, params_periodo = periodo.clausula()
            coletivas = _rows(
                connection.execute(
                    f"""{base},
                    propostas_do_autor AS (
                        SELECT DISTINCT id_proposta FROM linhas
                        WHERE {onde} AND parlamentar_slug = ?
                    )
                    SELECT tipo_parlamentar, nome_parlamentar, parlamentar_slug, {colunas}
                    FROM linhas
                    WHERE {onde_periodo}
                      AND tipo_parlamentar <> 'INDIVIDUAL'
                      AND parlamentar_slug <> ?
                      AND id_proposta IN (SELECT id_proposta FROM propostas_do_autor)
                    GROUP BY tipo_parlamentar, nome_parlamentar, parlamentar_slug
                    ORDER BY valor_base DESC NULLS LAST
                    """,
                    [*params, slug, *params_periodo, slug],
                )
            )
        for bloco in (*direta, *coletivas):
            base_v = bloco["valor_base"]
            des = bloco["desembolso_atribuido"]
            bloco["percentual_execucao"] = (
                None if des is None or not base_v else float(des) / float(base_v)
            )
        return {
            "autoria_direta": direta,
            "coletivas_nas_mesmas_propostas": coletivas,
            "apoio_identificavel": False,
            "limitacao": (
                "A tabela de emendas do Transferegov/SICONV registra um único autor "
                "por emenda (nome_parlamentar) e não tem campo de apoiador ou "
                "solicitante. Não é possível afirmar que este parlamentar apoiou ou "
                "solicitou uma emenda de comissão ou bancada. A lista mostra as "
                "emendas coletivas que caíram nas mesmas propostas emendadas por ele, "
                "e nunca é somada à autoria direta."
            ),
            "criterios": recorte.declarado(),
        }

    # ------------------------------------------------------- seleção múltipla

    def consolidado(self, slugs: list[str], recorte: Recorte) -> dict[str, Any]:
        """Totais de um CONJUNTO de parlamentares, num número só por medida.

        Existe porque a soma correta NÃO é derivável das linhas do ranking, e
        as duas metades da conta seguem regras opostas:

        * **Contagens deduplicam.** Dois parlamentares que assinaram emendas
          para a mesma proposta alcançaram UMA proposta, não duas; o mesmo vale
          para município e para a chave da emenda. `count(DISTINCT ...)` sobre
          as linhas dos selecionados é a única forma de saber isso — somar as
          contagens por parlamentar contaria o encontro duas vezes.

        * **Valores NÃO deduplicam.** Cada autor tem a sua parcela na proposta,
          e as parcelas somam. Deduplicar valor apagaria dinheiro real do
          orçamento. O desembolso já vem rateado na proporção da participação
          de cada emenda na proposta (ver REGRA_EXECUCAO), então somá-lo entre
          autores também não dupla-conta.

        O percentual de execução sai de `sum(desembolso) / sum(valor_base)` —
        a razão dos totais, nunca a média dos percentuais individuais. Média de
        percentual daria o mesmo peso a quem destinou mil reais e a quem
        destinou dez milhões, e é assim que uma execução consolidada mente.
        """
        recorte.validar()
        pedidos = normalizar_slugs(slugs)

        onde, params = recorte.clausula()
        base = self._base(recorte.metrica)
        marcadores = ", ".join("?" for _ in pedidos)
        with self._conexao() as connection:
            self._preparar(connection)
            linhas = _rows(
                connection.execute(
                    f"""{base}
                    SELECT count(DISTINCT parlamentar_slug)::BIGINT AS parlamentares,
                           count(*)::BIGINT AS registros,
                           count(DISTINCT chave_emenda)::BIGINT AS emendas,
                           count(DISTINCT id_proposta)::BIGINT AS propostas,
                           count(DISTINCT cod_municipio_ibge)
                               FILTER (WHERE abrangencia_territorial = 'municipal')::BIGINT
                               AS municipios,
                           count(DISTINCT cod_municipio_ibge)::BIGINT
                               AS municipios_com_registro,
                           sum(valor_cadastrado)::DECIMAL(38, 2) AS valor_cadastrado,
                           sum(valor_assinado)::DECIMAL(38, 2) AS valor_assinado,
                           sum(valor_base)::DECIMAL(38, 2) AS valor_base,
                           sum(desembolso_atribuido)::DECIMAL(38, 2)
                               AS desembolso_atribuido,
                           count(*) FILTER (WHERE rateio_estimado)::BIGINT
                               AS registros_rateio_estimado,
                           count(*) FILTER (WHERE estado_desembolso = 'sem_convenio')::BIGINT
                               AS registros_sem_convenio,
                           count(*) FILTER (WHERE estado_desembolso = 'sem_desembolso')::BIGINT
                               AS registros_sem_desembolso,
                           min(ano_emenda) AS primeiro_ano,
                           max(ano_emenda) AS ultimo_ano
                    FROM linhas
                    WHERE {onde} AND parlamentar_slug IN ({marcadores})
                    """,
                    [*params, *pedidos],
                )
            )
            presentes = [
                str(linha["parlamentar_slug"])
                for linha in _rows(
                    connection.execute(
                        f"""{base}
                        SELECT DISTINCT parlamentar_slug
                        FROM linhas
                        WHERE {onde} AND parlamentar_slug IN ({marcadores})
                        ORDER BY parlamentar_slug
                        """,
                        [*params, *pedidos],
                    )
                )
            ]

        totais = linhas[0] if linhas else {}
        base_valor = totais.get("valor_base")
        desembolso = totais.get("desembolso_atribuido")
        # Sem denominador não há taxa — e nunca 0%, que seria afirmar execução
        # nenhuma onde o que existe é ausência de base para calcular.
        execucao = (
            float(desembolso) / float(base_valor)
            if base_valor is not None
            and desembolso is not None
            and float(base_valor) != 0
            else None
        )
        return {
            "totais": {**totais, "percentual_execucao": execucao},
            "slugs_pedidos": pedidos,
            "slugs_com_dados": presentes,
            "slugs_sem_dados": [slug for slug in pedidos if slug not in presentes],
            "regra_contagem": (
                "propostas, municípios e emendas contam DISTINTOS no conjunto "
                "selecionado; valores somam sem deduplicar, porque cada autor "
                "tem parcela própria na proposta"
            ),
            "regra_execucao_consolidada": (
                "sum(desembolso_atribuido) / sum(valor_base) do conjunto — "
                "razão dos totais, nunca média dos percentuais individuais"
            ),
            "criterios": recorte.declarado(),
        }

    def comparacao(self, slug_a: str, slug_b: str, recorte: Recorte, *, ordenar: str = "valor") -> dict[str, Any] | None:
        """Os DOIS perfis com o MESMO recorte — um objeto só, para não haver
        como uma metade mudar de janela sem a outra."""
        a = self.resumo(slug_a, recorte, ordenar=ordenar)
        b = self.resumo(slug_b, recorte, ordenar=ordenar)
        if a is None or b is None:
            return None
        return {"a": a, "b": b, "criterios": recorte.declarado()}


def _normalizar(texto: str) -> str:
    import unicodedata

    sem_acento = "".join(
        c for c in unicodedata.normalize("NFD", texto or "") if unicodedata.category(c) != "Mn"
    )
    return sem_acento.casefold().strip()


__all__ = [
    "ABRANGENCIAS",
    "AnalisePorParlamentar",
    "METRICAS",
    "ORDENACOES",
    "ORDENACOES_PROPOSTAS",
    "REGRA_EXECUCAO",
    "Recorte",
    "TETO_PROPOSTAS",
    "TIPOS_AUTORIA_ESPECIAIS",
    "WarehouseQueryError",
    "slug_valido",
]
