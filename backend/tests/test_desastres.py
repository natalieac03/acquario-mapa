# Os DDLs do fixture espelham o contrato de colunas e são deliberadamente compactos.
# ruff: noqa: E501
from __future__ import annotations

import json
from pathlib import Path

import duckdb
import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.dependencies import get_auth_context
from app.desastres import (
    API_VIEWS,
    METRICS,
    DesastresQueryError,
    DesastresUnavailable,
    DesastresWarehouse,
    Filters,
)
from app.main import create_app


@pytest.fixture
def warehouse_path(tmp_path: Path) -> Path:
    folder = tmp_path / "warehouse"
    folder.mkdir()
    path = folder / "desastres.duckdb"
    connection = duckdb.connect(str(path))
    connection.execute("CREATE SCHEMA api")
    connection.execute("""CREATE TABLE api.eventos_municipais (
      protocolo_s2id VARCHAR, municipio_ibge_codigo VARCHAR, municipio_nome VARCHAR, uf VARCHAR,
      data_evento DATE, data_registro DATE, cobrade VARCHAR, tipologia_codigo VARCHAR,
      tipologia_descricao VARCHAR, grupo_desastre VARCHAR, status VARCHAR,
      mortos BIGINT, feridos BIGINT, enfermos BIGINT, desabrigados BIGINT,
      desalojados BIGINT, desaparecidos BIGINT, afetados BIGINT,
      habitacoes_danificadas BIGINT, habitacoes_destruidas BIGINT,
      instalacoes_saude_danificadas BIGINT, instalacoes_saude_destruidas BIGINT,
      instalacoes_ensino_danificadas BIGINT, instalacoes_ensino_destruidas BIGINT,
      danos_materiais DECIMAL(38,2), prejuizo_publico DECIMAL(38,2),
      prejuizo_privado DECIMAL(38,2), prejuizo_total_fonte DECIMAL(38,2),
      ano INTEGER, mes INTEGER, is_reconhecido BOOLEAN, is_desastre_natural BOOLEAN,
      total_deslocados BIGINT, total_prejuizo DECIMAL(38,2), has_divergencia_prejuizo BOOLEAN)""")
    connection.execute("""INSERT INTO api.eventos_municipais VALUES
      ('p1','4314902','Porto Alegre','RS',DATE '2024-05-01',DATE '2024-05-02','1','T1','Enxurrada','Hidrológico','Reconhecido',
       0,2,NULL,3,4,NULL,100,1,0,0,0,1,0,12.30,20.00,30.00,50.00,2024,5,true,true,7,50.00,false),
      ('p2','4305108','Caxias do Sul','RS',DATE '2023-02-03',NULL,'2','T2','Incêndio','Tecnológico','Registro',
       NULL,0,0,0,0,0,0,0,0,0,0,0,0,NULL,NULL,NULL,NULL,2023,2,false,false,0,NULL,false)""")
    connection.execute(
        "CREATE VIEW api.eventos_naturais AS SELECT * FROM api.eventos_municipais WHERE is_desastre_natural"
    )
    connection.execute(
        "CREATE VIEW api.resumo_municipal_anual AS SELECT ano, municipio_ibge_codigo, count(*) quantidade_registros FROM api.eventos_municipais GROUP BY ALL"
    )
    connection.execute(
        "CREATE VIEW api.resumo_municipal_tipologia AS SELECT municipio_ibge_codigo, tipologia_codigo, count(*) quantidade_registros FROM api.eventos_municipais GROUP BY ALL"
    )
    connection.execute(
        "CREATE VIEW api.resumo_municipal_grupo AS SELECT municipio_ibge_codigo, grupo_desastre, count(*) quantidade_registros FROM api.eventos_municipais GROUP BY ALL"
    )
    connection.execute(
        "CREATE VIEW api.ranking_recorrencia_municipal AS SELECT municipio_ibge_codigo, count(*) quantidade_registros, row_number() over() posicao FROM api.eventos_municipais GROUP BY municipio_ibge_codigo"
    )
    connection.execute(
        "CREATE VIEW api.indicadores_danos_humanos AS SELECT municipio_ibge_codigo, sum(afetados) afetados, sum(total_deslocados) total_deslocados FROM api.eventos_municipais GROUP BY ALL"
    )
    connection.execute(
        "CREATE VIEW api.indicadores_danos_materiais AS SELECT municipio_ibge_codigo, sum(danos_materiais) danos_materiais FROM api.eventos_municipais GROUP BY ALL"
    )
    connection.execute(
        "CREATE VIEW api.indicadores_prejuizos AS SELECT municipio_ibge_codigo, sum(prejuizo_total_fonte) prejuizo_total_fonte FROM api.eventos_municipais GROUP BY ALL"
    )
    connection.execute(
        "CREATE VIEW api.serie_anual AS SELECT ano, count(*) quantidade_registros FROM api.eventos_municipais GROUP BY ano"
    )
    connection.close()
    (folder / "final_status.json").write_text(
        json.dumps(
            {
                "status": "APPROVED",
                "gate_error_count": 0,
                "rows": 2,
                "natural_rows": 1,
                "api_views": sorted(API_VIEWS),
            }
        ),
        encoding="utf-8",
    )
    return path


def client_for(path: Path, *, authenticated: bool = True) -> TestClient:
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        desastres_duckdb_path=path, desastres_require_approved=True
    )
    if authenticated:
        app.dependency_overrides[get_auth_context] = lambda: object()
    return TestClient(app)


@pytest.mark.parametrize("path_kind", ["missing", "directory"])
def test_invalid_paths(tmp_path: Path, path_kind: str) -> None:
    path = tmp_path / "missing.duckdb"
    if path_kind == "directory":
        path.mkdir()
    with pytest.raises(DesastresUnavailable):
        DesastresWarehouse(path).status()


def test_unconfigured_path() -> None:
    with pytest.raises(DesastresUnavailable):
        DesastresWarehouse(None).status()


@pytest.mark.parametrize(
    "payload",
    [
        None,
        "invalid",
        {"status": "REJECTED", "gate_error_count": 0},
        {"status": "APPROVED", "gate_error_count": 1},
    ],
)
def test_status_gate(warehouse_path: Path, payload) -> None:
    status = warehouse_path.parent / "final_status.json"
    if payload is None:
        status.unlink()
    elif payload == "invalid":
        status.write_text("{", encoding="utf-8")
    else:
        status.write_text(json.dumps(payload), encoding="utf-8")
    with pytest.raises(DesastresUnavailable):
        DesastresWarehouse(warehouse_path).status()


def test_missing_view_or_column(warehouse_path: Path) -> None:
    connection = duckdb.connect(str(warehouse_path))
    connection.execute("DROP VIEW api.serie_anual")
    connection.close()
    with pytest.raises(DesastresUnavailable):
        DesastresWarehouse(warehouse_path).resumo(Filters())


def test_read_only_connection(warehouse_path: Path) -> None:
    with (
        DesastresWarehouse(warehouse_path).connection() as connection,
        pytest.raises(duckdb.Error),
    ):
        connection.execute("CREATE TABLE forbidden(i int)")


def test_filters_semantics_and_public_serialization(warehouse_path: Path) -> None:
    warehouse = DesastresWarehouse(warehouse_path)
    recognized = warehouse.resumo(
        Filters(
            ano=2024,
            mes=5,
            municipio="4314902",
            tipologia="T1",
            grupo="Hidrológico",
            status="Reconhecido",
            is_reconhecido=True,
            is_desastre_natural=True,
        )
    )
    assert recognized["quantidade_registros"] == 1
    assert recognized["quantidade_reconhecida"] == 1
    assert recognized["quantidade_status_registro"] == 0
    assert recognized["quantidade_naturais"] == 1
    assert recognized["prejuizo_total_fonte"] == "50.00"
    events = warehouse.eventos(Filters(), offset=0, limit=10, sort_by="data_evento", order="asc")
    assert events["items"][0]["data_evento"] == "2023-02-03"
    assert events["items"][0]["mortos"] is None
    assert events["items"][0]["feridos"] == 0
    assert "arquivo_fonte" not in events["items"][0]


def test_sql_injection_is_a_value(warehouse_path: Path) -> None:
    result = DesastresWarehouse(warehouse_path).resumo(Filters(tipologia="T1' OR 1=1 --"))
    assert result["quantidade_registros"] == 0


def test_isolated_from_transferegov(warehouse_path: Path) -> None:
    settings = Settings(
        desastres_duckdb_path=warehouse_path,
        transferegov_duckdb_path=warehouse_path.parent / "other.duckdb",
    )
    assert settings.desastres_duckdb_path != settings.transferegov_duckdb_path
    assert DesastresWarehouse(settings.desastres_duckdb_path).status()["rows"] == 2


def test_eight_endpoints_and_pagination(warehouse_path: Path) -> None:
    client = client_for(warehouse_path)
    paths = [
        "status",
        "resumo",
        "serie",
        "municipios",
        "municipios/4314902",
        "tipologias",
        "grupos",
        "eventos",
    ]
    for path in paths:
        response = client.get(f"/api/v1/desastres/{path}")
        assert response.status_code == 200, (path, response.text)
    page = client.get("/api/v1/desastres/eventos?limit=1&offset=1").json()
    assert page["total"] == 2 and len(page["items"]) == 1


@pytest.mark.parametrize(
    "query",
    [
        "ano=2022",
        "mes=13",
        "municipio=123",
        "status=qualquer",
        "metric=drop_table",
        "sort_by=protocolo_s2id",
        "limit=9999",
        "status=Registro&is_reconhecido=true",
    ],
)
def test_http_validation(warehouse_path: Path, query: str) -> None:
    endpoint = "municipios" if "metric=" in query or "sort_by=" in query else "eventos"
    assert (
        client_for(warehouse_path).get(f"/api/v1/desastres/{endpoint}?{query}").status_code == 422
    )


def test_503_does_not_expose_path(tmp_path: Path) -> None:
    response = client_for(tmp_path / "secret-location.duckdb").get("/api/v1/desastres/status")
    assert response.status_code == 503
    assert "secret-location" not in response.text


def test_authentication_is_required(warehouse_path: Path) -> None:
    assert (
        client_for(warehouse_path, authenticated=False).get("/api/v1/desastres/status").status_code
        == 401
    )


def test_municipality_without_records_is_not_zero(warehouse_path: Path) -> None:
    response = client_for(warehouse_path).get("/api/v1/desastres/municipios/4300000")
    assert response.status_code == 404


@pytest.mark.parametrize("metric", sorted(METRICS))
def test_all_municipality_metrics_execute(warehouse_path: Path, metric: str) -> None:
    result = DesastresWarehouse(warehouse_path).municipios(
        Filters(), metric=metric, offset=0, limit=10, sort_by=metric, order="desc"
    )

    assert result["metric"] == metric
    assert result["items"]
    assert all(item["valor"] == item[metric] for item in result["items"])


def test_query_failure_logs_original_exception(
    warehouse_path: Path, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    import duckdb

    def fail_to_connect(*_args, **_kwargs):
        raise duckdb.BinderException("original-duckdb-error-marker")

    monkeypatch.setattr(duckdb, "connect", fail_to_connect)
    with (
        caplog.at_level("ERROR", logger="app.desastres"),
        pytest.raises(DesastresQueryError, match="Falha ao consultar"),
    ):
        DesastresWarehouse(warehouse_path).status()

    assert "BinderException" in caplog.text
    assert "original-duckdb-error-marker" in caplog.text
