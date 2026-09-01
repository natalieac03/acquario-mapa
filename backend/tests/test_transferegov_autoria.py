"""Regressões do modo parlamentar sobre a linhagem de autoria (retrofit RS).

Dois defeitos reais motivam estes testes:

- as marts de autoria nasceram SEM ano no grão, e o _janela() das rotas de
  emenda estourava BinderException (500 cru na tela) contra elas; a guarda
  de esquema agora transforma isso em 503 com a instrução exata;
- a mart geral não distingue "destinado AO município" de "destinado a uma
  entidade estadual sediada nele" — Três Palmeiras é o caso-sentinela:
  R$ 716.250,00 supramunicipais e nada municipal, e o mapa antigo pintava
  tudo como se fosse do município.
"""

from __future__ import annotations

import json
from decimal import Decimal
from pathlib import Path

import duckdb
import pytest

from app.transferegov import TransferegovWarehouse, WarehouseUnavailable


def _warehouse_autoria(tmp_path: Path, *, com_ano_na_autoria: bool = True) -> Path:
    """Warehouse mínimo para o recorte por autor: marts de emenda com ano,
    mart de autoria (com ou sem ano, conforme o teste), o grão de relações
    e a execução por convênio para o booleano de desembolso."""
    warehouse_dir = tmp_path / "warehouse"
    warehouse_dir.mkdir()
    database = warehouse_dir / "acquario_rs.duckdb"
    connection = duckdb.connect(str(database))
    for schema in ("core", "mart", "api"):
        connection.execute(f"CREATE SCHEMA {schema}")
    connection.execute(
        """
        CREATE TABLE mart.emendas_resumo (
            ano_emenda INTEGER, quantidade_emendas BIGINT,
            valor_total DECIMAL(38,2), valor_com_partido DECIMAL(38,2),
            valor_sem_partido_atribuivel DECIMAL(38,2),
            valor_nao_identificado DECIMAL(38,2),
            valor_atribuido_sem_revisao DECIMAL(38,2)
        )
        """
    )
    ano = "ano_emenda INTEGER," if com_ano_na_autoria else ""
    connection.execute(
        f"""
        CREATE TABLE mart.emendas_autoria_municipio (
            parlamentar_slug VARCHAR, nome_parlamentar VARCHAR,
            cod_municipio_ibge VARCHAR, {ano}
            municipio_proponente VARCHAR,
            quantidade_relacoes_total BIGINT,
            relacoes_zero_confirmado BIGINT,
            relacoes_supramunicipais BIGINT,
            relacoes_em_revisao BIGINT,
            valor_destinado_municipal DECIMAL(38,2),
            valor_supramunicipal_excluido DECIMAL(38,2)
        )
        """
    )
    connection.execute(
        "CREATE VIEW api.emendas_autoria_municipio AS "
        "SELECT * FROM mart.emendas_autoria_municipio"
    )
    connection.execute(
        """
        CREATE TABLE core.emendas_relacoes (
            parlamentar_slug VARCHAR, id_proposta VARCHAR,
            cod_municipio_ibge VARCHAR, ano_emenda INTEGER,
            valor_emenda_assinada DECIMAL(38,2)
        )
        """
    )
    connection.execute(
        """
        CREATE TABLE mart.execucao_por_convenio (
            id_proposta VARCHAR, valor_desembolsado_eventos DECIMAL(38,2)
        )
        """
    )
    if com_ano_na_autoria:
        connection.execute(
            """
            INSERT INTO mart.emendas_autoria_municipio VALUES
            -- Três Palmeiras: só registro supramunicipal, nada municipal.
            ('paulo-pimenta', 'PAULO PIMENTA', '4321857', 2026, 'TRES PALMEIRAS',
             1, 0, 1, 0, 0.00, 716250.00),
            -- Porto Alegre: destinado municipal com desembolso registrado.
            ('paulo-pimenta', 'PAULO PIMENTA', '4314902', 2020, 'PORTO ALEGRE',
             2, 0, 0, 0, 200000.00, 0.00)
            """
        )
    connection.execute(
        """
        INSERT INTO core.emendas_relacoes VALUES
        ('paulo-pimenta', 'P1', '4321857', 2026, 716250.00),
        ('paulo-pimenta', 'P2', '4314902', 2020, 200000.00),
        -- Coautora na MESMA proposta: exercita o rateio do desembolso —
        -- sem ele, os 150 mil do convênio contariam inteiros para os dois.
        ('outra-autora', 'P2', '4314902', 2019, 100000.00)
        """
    )
    # Só a proposta de Porto Alegre tem desembolso: Três Palmeiras deve
    # voltar com sem_desembolso_registrado = true.
    connection.execute(
        "INSERT INTO mart.execucao_por_convenio VALUES ('P2', 150000.00)"
    )
    connection.close()
    (warehouse_dir / "final_status.json").write_text(
        json.dumps(
            {
                "status": "APPROVED",
                "gate_error_count": 0,
                "run_id": "rs-test",
                "source_rows": 2,
                "municipalities": 2,
                "proposals": 2,
            }
        ),
        encoding="utf-8",
    )
    return database


def _municipios_do_pimenta(database: Path) -> dict[str, dict]:
    warehouse = TransferegovWarehouse(database, require_approved=True)
    resultado = warehouse.emendas_municipios(
        q=None,
        offset=0,
        limit=100,
        sort_by="valor",
        order="desc",
        ano_min=2010,
        parlamentar="PAULO PIMENTA",
    )
    return {item["cod_municipio_ibge"]: item for item in resultado["items"]}


def test_mart_de_autoria_sem_ano_vira_503_instrutivo(tmp_path: Path) -> None:
    """Contra um warehouse anterior à autoria-com-ano, a falha precisa ser
    WarehouseUnavailable (503) com a instrução de rebuild — nunca a
    BinderException crua do DuckDB subindo como 500."""
    database = _warehouse_autoria(tmp_path, com_ano_na_autoria=False)
    warehouse = TransferegovWarehouse(database, require_approved=True)
    with pytest.raises(WarehouseUnavailable) as erro:
        warehouse.emendas_municipios(
            q=None, offset=0, limit=100, sort_by="valor", order="desc",
            parlamentar="PAULO PIMENTA",
        )
    assert "autoria" in str(erro.value)
    assert "Reconstrua" in str(erro.value)


def test_tres_palmeiras_e_supramunicipal_com_municipal_zero(tmp_path: Path) -> None:
    por_municipio = _municipios_do_pimenta(_warehouse_autoria(tmp_path))
    tres_palmeiras = por_municipio["4321857"]
    assert tres_palmeiras["categoria_cartografica"] == "registro_supramunicipal"
    assert tres_palmeiras["valor_emendas"] == Decimal("0.00")
    assert tres_palmeiras["valor_destinado_municipal"] == Decimal("0.00")
    assert tres_palmeiras["valor_supramunicipal_excluido"] == Decimal("716250.00")


def test_sem_desembolso_registrado_e_booleano_por_municipio(tmp_path: Path) -> None:
    por_municipio = _municipios_do_pimenta(_warehouse_autoria(tmp_path))
    assert por_municipio["4321857"]["sem_desembolso_registrado"] is True
    porto_alegre = por_municipio["4314902"]
    assert porto_alegre["sem_desembolso_registrado"] is False
    assert porto_alegre["categoria_cartografica"] == "valor_positivo"
    assert porto_alegre["valor_emendas"] == Decimal("200000.00")


def test_execucao_do_parlamentar_rateia_desembolso_por_emenda_assinada(
    tmp_path: Path,
) -> None:
    """P2 tem R$ 150 mil desembolsados e dois autores (Pimenta com 200 mil
    assinados, a coautora com 100 mil): o rateio proporcional atribui 2/3 do
    desembolso ao Pimenta. Sem rateio, os 150 mil contariam inteiros."""
    warehouse = TransferegovWarehouse(_warehouse_autoria(tmp_path), require_approved=True)
    execucao = warehouse.emendas_execucao_parlamentar(
        parlamentar="PAULO PIMENTA", ano_min=2010
    )
    assert execucao["valor_destinado"] == Decimal("916250.00")
    assert execucao["valor_desembolsado_uniao"] == Decimal("100000.00")
    assert execucao["criterio_rateio"] == "proporcional_emenda_assinada_por_proposta"


def test_execucao_recorta_o_numerador_mas_nao_o_denominador_do_rateio(
    tmp_path: Path,
) -> None:
    """A janela recorta as emendas DO AUTOR; o cofinanciamento da proposta
    (denominador do rateio) é o que ele é, independente do recorte da tela.

    Com ano_min=2020 a linha de 2019 da coautora sai do numerador de quem a
    consultar, mas continua no denominador de P2 — o Pimenta segue com 2/3.
    Com ano_min=2021 só resta P1 (2026), que não tem desembolso: zero."""
    database = _warehouse_autoria(tmp_path)
    warehouse = TransferegovWarehouse(database, require_approved=True)
    ate_2020 = warehouse.emendas_execucao_parlamentar(
        parlamentar="PAULO PIMENTA", ano_min=2020
    )
    assert ate_2020["valor_destinado"] == Decimal("916250.00")
    assert ate_2020["valor_desembolsado_uniao"] == Decimal("100000.00")
    so_2026 = warehouse.emendas_execucao_parlamentar(
        parlamentar="PAULO PIMENTA", ano_min=2021
    )
    assert so_2026["valor_destinado"] == Decimal("716250.00")
    assert so_2026["valor_desembolsado_uniao"] == Decimal("0.00")


def test_execucao_de_autor_sem_emendas_volta_zerada(tmp_path: Path) -> None:
    warehouse = TransferegovWarehouse(_warehouse_autoria(tmp_path), require_approved=True)
    execucao = warehouse.emendas_execucao_parlamentar(
        parlamentar="NINGUEM DE NADA", ano_min=2010
    )
    assert execucao["valor_destinado"] == Decimal("0.00")
    assert execucao["valor_desembolsado_uniao"] == Decimal("0.00")
