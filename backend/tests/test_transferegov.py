from __future__ import annotations

import json
from pathlib import Path

import duckdb
import pytest

from app.transferegov import TransferegovWarehouse, WarehouseUnavailable


@pytest.fixture
def warehouse_path(tmp_path: Path) -> Path:
    warehouse_dir = tmp_path / "warehouse"
    warehouse_dir.mkdir()
    database = warehouse_dir / "acquario_go.duckdb"
    connection = duckdb.connect(str(database))
    connection.execute("CREATE SCHEMA api")
    connection.execute(
        """
        CREATE TABLE api.indicadores_municipio AS
        SELECT * FROM (VALUES
          ('5208707', 'Goiânia', 'GO', 10, 3, 2020, 2026,
           1000::DECIMAL(38,2), 800::DECIMAL(38,2), 200::DECIMAL(38,2),
           4, 2, 900::DECIMAL(38,2), 700::DECIMAL(38,2), 200::DECIMAL(38,2),
           600::DECIMAL(38,2), 500::DECIMAL(38,2), 3, 450::DECIMAL(38,2),
           2, 500::DECIMAL(38,2), 5, 600::DECIMAL(38,2)),
          ('5201108', 'Anápolis', 'GO', 5, 2, 2021, 2026,
           500::DECIMAL(38,2), 400::DECIMAL(38,2), 100::DECIMAL(38,2),
           2, 1, 450::DECIMAL(38,2), 350::DECIMAL(38,2), 100::DECIMAL(38,2),
           300::DECIMAL(38,2), 250::DECIMAL(38,2), 2, 225::DECIMAL(38,2),
           1, 250::DECIMAL(38,2), 3, 300::DECIMAL(38,2))
        ) AS t(
          cod_municipio_ibge, municipio_proponente, uf_proponente, quantidade_propostas,
          proponentes_distintos, primeiro_ano_proposta, ultimo_ano_proposta,
          valor_global_propostas, valor_repasse_propostas,
          valor_contrapartida_propostas, quantidade_convenios, convenios_ativos,
          valor_global_convenios, valor_repasse_convenios,
          valor_contrapartida_convenios, valor_empenhado_convenios,
          valor_desembolsado_convenios, quantidade_pagamentos, valor_pago,
          quantidade_desembolsos, valor_desembolsado_eventos,
          quantidade_empenhos, valor_empenho_eventos
        )
        """
    )
    connection.execute(
        "CREATE VIEW api.resumo_geral AS SELECT 'proponente' AS base_territorial, "
        "'GO' AS ufs_do_recorte, 2 AS municipios, 15 AS propostas"
    )
    connection.execute(
        """
        CREATE TABLE api.metadados AS SELECT * FROM (VALUES
          ('siconv_proposta', 'UF_PROPONENTE', 'equals', 'GO', 'proponente',
           'Unidade territorial do PROPONENTE que apresentou a proposta.')
        ) AS t(tabela_raiz, coluna, operador, valores, base_territorial, definicao)
        """
    )
    connection.execute(
        """
        CREATE TABLE api.propostas AS SELECT * FROM (VALUES
          ('p1', 'GO', 'Goiânia', '5208707', 2026, '1', 'Convênio', 'x',
           'Prefeitura', 'Aprovada', 'Construção de escola', DATE '2026-01-01',
           DATE '2026-02-01', DATE '2027-02-01', 1000::DECIMAL(38,2),
           800::DECIMAL(38,2), 200::DECIMAL(38,2))
        ) AS t(id_proposta, uf_proponente, municipio_proponente, cod_municipio_ibge, ano_proposta,
          numero_proposta, modalidade, identificador_proponente, nome_proponente,
          situacao_proposta, objeto_proposta, data_proposta, data_inicio_vigencia,
          data_fim_vigencia, valor_global, valor_repasse, valor_contrapartida)
        """
    )
    connection.execute(
        """
        CREATE TABLE api.convenios AS SELECT * FROM (VALUES
          ('10', 'p1', 2026, 'Em execução', 'SIM', 'proc', DATE '2026-03-01',
           DATE '2026-03-01', DATE '2027-03-01', 900::DECIMAL(38,2),
           700::DECIMAL(38,2), 200::DECIMAL(38,2), 600::DECIMAL(38,2),
           500::DECIMAL(38,2))
        ) AS t(numero_convenio, id_proposta, ano_convenio, situacao_convenio,
          instrumento_ativo, numero_processo, data_assinatura, data_inicio_vigencia,
          data_fim_vigencia, valor_global, valor_repasse, valor_contrapartida,
          valor_empenhado_informado, valor_desembolsado_informado)
        """
    )
    connection.close()
    (warehouse_dir / "final_status.json").write_text(
        json.dumps(
            {
                "run_id": "go-test",
                "status": "APPROVED",
                "source_rows": 100,
                "municipalities": 2,
                "proposals": 1,
                "gate_error_count": 0,
            }
        ),
        encoding="utf-8",
    )
    return database


def test_requires_approved_status(warehouse_path: Path) -> None:
    status_path = warehouse_path.parent / "final_status.json"
    payload = json.loads(status_path.read_text(encoding="utf-8"))
    payload["status"] = "FAILED"
    status_path.write_text(json.dumps(payload), encoding="utf-8")

    with pytest.raises(WarehouseUnavailable):
        TransferegovWarehouse(warehouse_path).resumo()


def test_reads_summary_and_metadata(warehouse_path: Path) -> None:
    warehouse = TransferegovWarehouse(warehouse_path)

    assert warehouse.metadata().run_id == "go-test"
    resumo = warehouse.resumo()
    assert resumo["municipios"] == 2
    assert resumo["propostas"] == 15
    # A base territorial viaja no resumo: é o rótulo que a interface deve usar.
    assert resumo["base_territorial"] == "proponente"
    metadados = warehouse.metadados()
    assert metadados[0]["base_territorial"] == "proponente"
    assert "PROPONENTE" in metadados[0]["definicao"]


def test_filters_and_pages_municipalities(warehouse_path: Path) -> None:
    result = TransferegovWarehouse(warehouse_path).municipios(
        q="goi", offset=0, limit=10, sort_by="valor_pago", order="desc"
    )

    assert result["total"] == 1
    assert result["items"][0]["cod_municipio_ibge"] == "5208707"


def test_filters_proposals_and_joins_convention_territory(warehouse_path: Path) -> None:
    warehouse = TransferegovWarehouse(warehouse_path)
    proposals = warehouse.propostas(
        ibge_code="5208707",
        ano=2026,
        situacao="Aprovada",
        q="escola",
        offset=0,
        limit=10,
    )
    conventions = warehouse.convenios(
        ibge_code="5208707",
        ano=2026,
        situacao="Em execução",
        offset=0,
        limit=10,
    )

    assert proposals["total"] == 1
    assert conventions["total"] == 1
    assert conventions["items"][0]["municipio_proponente"] == "Goiânia"


def test_rotas_http_leem_a_configuracao_do_settings(warehouse_path):
    """Regressão do AttributeError que derrubava TODAS as rotas com 500.

    O Settings não declarava `transferegov_duckdb_path`; o .env estava
    correto e era ignorado, e `get_warehouse` explodia na resolução de
    dependência — antes de qualquer _safe_call. Passou meses invisível
    porque nenhum teste entrava por HTTP: todos construíam o
    TransferegovWarehouse diretamente. Este entra pela porta da frente:
    HTTP -> Settings -> get_warehouse -> rota.
    """
    from fastapi.testclient import TestClient

    from app.config import Settings, get_settings
    from app.dependencies import get_auth_context
    from app.main import create_app


    app = create_app()
    app.dependency_overrides[get_auth_context] = lambda: object()
    app.dependency_overrides[get_settings] = lambda: Settings(
        transferegov_duckdb_path=warehouse_path,
        transferegov_require_approved=True,
    )
    client = TestClient(app)

    resposta = client.get("/api/v1/transferegov/status")
    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["run_id"] == "go-test"

    resposta = client.get("/api/v1/transferegov/resumo")
    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["base_territorial"] == "proponente"
