"""Warehouse Transferegov: gate de aprovação, consultas, erros e busca.

Pelo menos um teste entra por HTTP (Settings -> get_warehouse -> rota), não construindo o
TransferegovWarehouse direto. A base territorial viaja no resumo: é o rótulo da interface.
500: mensagem genérica e id da requisição, traceback completo no log com o mesmo id.
503: o detalhe só sai em desenvolvimento e nunca na vitrine pública; vai sempre ao log.
"""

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
    from fastapi.testclient import TestClient

    from app.config import Settings, get_settings
    from app.dependencies import get_auth_context
    from app.main import create_app
    from app.public_demo import get_reader_context


    app = create_app()
    app.dependency_overrides[get_auth_context] = lambda: object()
    app.dependency_overrides[get_reader_context] = lambda: object()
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


def test_erro_inesperado_nao_vaza_detalhe_e_devolve_o_request_id(
    warehouse_path, monkeypatch, caplog
):
    from fastapi.testclient import TestClient

    from app.config import Settings, get_settings
    from app.dependencies import get_auth_context
    from app.main import create_app
    from app.public_demo import get_reader_context
    from app.transferegov import TransferegovWarehouse

    segredo = "SELECT * FROM interno WHERE caminho='/srv/segredo/acquario.duckdb'"

    def explodir(self):
        raise RuntimeError(segredo)

    monkeypatch.setattr(TransferegovWarehouse, "resumo", explodir)
    app = create_app()
    app.dependency_overrides[get_auth_context] = lambda: object()
    app.dependency_overrides[get_reader_context] = lambda: object()
    app.dependency_overrides[get_settings] = lambda: Settings(
        transferegov_duckdb_path=warehouse_path,
        transferegov_require_approved=True,
    )

    with caplog.at_level("ERROR"):
        resposta = TestClient(app, raise_server_exceptions=False).get(
            "/api/v1/transferegov/resumo"
        )

    assert resposta.status_code == 500
    detalhe = resposta.json()["detail"]
    request_id = resposta.headers["X-Request-ID"]
    assert detalhe == (
        f"Erro interno ao consultar o warehouse. Código da requisição: {request_id}."
    )
    assert "SELECT" not in detalhe and "RuntimeError" not in detalhe
    registro = next(r for r in caplog.records if "Erro inesperado" in r.getMessage())
    assert request_id in registro.getMessage()
    assert registro.exc_info is not None
    assert segredo in str(registro.exc_info[1])


def _status_com(settings_kwargs, tmp_path):
    from fastapi.testclient import TestClient

    from app.config import Settings, get_settings
    from app.dependencies import get_auth_context
    from app.main import create_app
    from app.public_demo import get_reader_context

    app = create_app()
    app.dependency_overrides[get_auth_context] = lambda: object()
    app.dependency_overrides[get_reader_context] = lambda: object()
    app.dependency_overrides[get_settings] = lambda: Settings(
        transferegov_duckdb_path=tmp_path / "srv" / "acquario_go.duckdb",
        **settings_kwargs,
    )
    return TestClient(app).get("/api/v1/transferegov/status")


@pytest.mark.parametrize(
    "ambiente",
    [
        {"app_env": "production"},
        {"app_env": "test"},
        {"app_env": "development", "public_demo": True, "auth_required": True},
    ],
    ids=["producao", "teste", "public-demo"],
)
def test_503_do_warehouse_nao_revela_caminho(ambiente, tmp_path, caplog):
    with caplog.at_level("ERROR"):
        resposta = _status_com(ambiente, tmp_path)
    assert resposta.status_code == 503
    detalhe = resposta.json()["detail"]
    assert detalhe == "Warehouse Transferegov indisponível nesta instalação."
    assert "/" not in detalhe and ".duckdb" not in detalhe
    assert any(str(tmp_path) in registro.getMessage() for registro in caplog.records)


def test_503_em_desenvolvimento_mantem_a_dica(tmp_path):
    resposta = _status_com({"app_env": "development"}, tmp_path)
    assert resposta.status_code == 503
    detalhe = resposta.json()["detail"]
    assert "TRANSFEREGOV_DUCKDB_PATH" in detalhe
    assert ".duckdb" in detalhe


def test_503_em_desenvolvimento_aponta_pasta_em_vez_de_arquivo(tmp_path):
    from fastapi.testclient import TestClient

    from app.config import Settings, get_settings
    from app.dependencies import get_auth_context
    from app.main import create_app
    from app.public_demo import get_reader_context

    app = create_app()
    app.dependency_overrides[get_auth_context] = lambda: object()
    app.dependency_overrides[get_reader_context] = lambda: object()
    app.dependency_overrides[get_settings] = lambda: Settings(
        app_env="development", transferegov_duckdb_path=tmp_path
    )
    detalhe = TestClient(app).get("/api/v1/transferegov/status").json()["detail"]
    assert "aponta para uma pasta" in detalhe


@pytest.mark.parametrize("termo", ["goiania", "GOIÂNIA", "goiânia"])
def test_busca_do_warehouse_ignora_acento(termo, warehouse_path):
    resultado = TransferegovWarehouse(warehouse_path).municipios(
        q=termo, offset=0, limit=10, sort_by="municipio", order="asc"
    )
    assert [item["municipio_proponente"] for item in resultado["items"]] == ["Goiânia"]


@pytest.mark.parametrize("termo", ["100%", "%", "_"])
def test_busca_do_warehouse_trata_porcento_como_texto(termo, warehouse_path):
    warehouse = TransferegovWarehouse(warehouse_path)
    municipios = warehouse.municipios(q=termo, offset=0, limit=10, sort_by="municipio", order="asc")
    assert municipios["total"] == 0
    propostas = warehouse.propostas(
        ibge_code=None, ano=None, situacao=None, q=termo, offset=0, limit=10
    )
    assert propostas["total"] == 0


def test_caminho_configurado_inexistente_cai_no_banco_padrao(tmp_path, monkeypatch):
    from app import config
    from app.config import Settings

    banco = tmp_path / "emendas" / "acquario.duckdb"
    banco.parent.mkdir()
    banco.write_bytes(b"")
    monkeypatch.setitem(config.BANCO_PADRAO, "transferegov_duckdb_path", banco)
    antigo = Settings(transferegov_duckdb_path=tmp_path / "caminho-antigo.duckdb")
    existente = Settings(transferegov_duckdb_path=tmp_path)
    assert antigo.transferegov_duckdb_path == banco
    assert existente.transferegov_duckdb_path == tmp_path
