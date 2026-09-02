"""Análise genérica por parlamentar: recorte único, rateio sem dupla contagem,
ranking recalculado por métrica, autoria separada de apoio e ausência que
nunca vira zero.

O warehouse de teste é pequeno de propósito e cada linha existe para provar
uma regra:

- P1 tem DOIS convênios e DOIS desembolsos: se o join não agregasse antes, a
  emenda apareceria quatro vezes.
- P2 tem três autores (dois individuais e uma comissão) e um desembolso de
  400: o rateio proporcional é o que impede 400 x 3 = 1.200.
- P3 é de proponente ESTADUAL sediado no município 4300001: não pode entrar
  no ranking municipal desse município.
- P4 é zero confirmado com convênio desembolsado: percentual sem denominador
  é NULO, não 0% nem infinito.
"""

from __future__ import annotations

import json
from decimal import Decimal
from pathlib import Path

import duckdb
import pytest

from app.emendas_parlamentares import (
    METRICAS,
    ORDENACOES,
    TETO_CONSOLIDADO,
    TETO_PROPOSTAS,
    AnalisePorParlamentar,
    Recorte,
    normalizar_slugs,
    slug_valido,
)
from app.transferegov import TransferegovWarehouse

A = "ana-alfa"
B = "bruno-beta"
COM = "com-saude"


def _warehouse(tmp_path: Path) -> Path:
    pasta = tmp_path / "warehouse"
    pasta.mkdir()
    banco = pasta / "acquario_rs.duckdb"
    con = duckdb.connect(str(banco))
    for schema in ("core", "mart", "api", "warehouse"):
        con.execute(f"CREATE SCHEMA {schema}")
    # Guardas de esquema das rotas de emenda.
    con.execute(
        "CREATE TABLE mart.emendas_resumo (ano_emenda INTEGER, quantidade_emendas BIGINT, "
        "valor_total DECIMAL(38,2), valor_com_partido DECIMAL(38,2), "
        "valor_sem_partido_atribuivel DECIMAL(38,2), valor_nao_identificado DECIMAL(38,2), "
        "valor_atribuido_sem_revisao DECIMAL(38,2))"
    )
    con.execute(
        "CREATE TABLE mart.emendas_autoria_municipio (parlamentar_slug VARCHAR, "
        "ano_emenda INTEGER, cod_municipio_ibge VARCHAR)"
    )
    con.execute(
        "CREATE TABLE warehouse.build_info (run_id VARCHAR, built_at_utc VARCHAR)"
    )
    con.execute("INSERT INTO warehouse.build_info VALUES ('rs-teste', '2026-08-31T20:00:00Z')")
    con.execute(
        """
        CREATE TABLE core.emendas_relacoes (
            registro_id VARCHAR, parlamentar_slug VARCHAR, nome_parlamentar VARCHAR,
            tipo_parlamentar VARCHAR, id_proposta VARCHAR, numero_proposta VARCHAR,
            chave_emenda VARCHAR, numero_emenda VARCHAR, codigo_programa_emenda VARCHAR,
            ano_emenda INTEGER, impositiva BOOLEAN, cod_municipio_ibge VARCHAR,
            municipio_proponente VARCHAR, uf_proponente VARCHAR, nome_proponente VARCHAR,
            identificador_proponente VARCHAR, natureza_proponente VARCHAR,
            abrangencia_territorial VARCHAR,
            valor_cadastrado_proposta_emenda DECIMAL(38,2), valor_cadastrado_invalido BOOLEAN,
            valor_emenda_assinada DECIMAL(38,2), valor_zero_confirmado BOOLEAN
        )
        """
    )
    con.execute(
        """
        INSERT INTO core.emendas_relacoes VALUES
        ('r1', 'ana-alfa', 'ANA ALFA', 'INDIVIDUAL', 'P1', '1/2020', 'K1', 'E1', 'PG', 2020, true,
         '4300001', 'ALFAVILLE', 'RS', 'MUNICIPIO DE ALFAVILLE', '111', 'publico_municipal',
         'municipal', 100.00, false, 100.00, false),
        ('r2', 'ana-alfa', 'ANA ALFA', 'INDIVIDUAL', 'P2', '2/2021', 'K2', 'E2', 'PG', 2021, true,
         '4300002', 'BETAVILLE', 'RS', 'MUNICIPIO DE BETAVILLE', '222', 'publico_municipal',
         'municipal', 150.00, false, 200.00, false),
        ('r3', 'ana-alfa', 'ANA ALFA', 'INDIVIDUAL', 'P3', '3/2022', 'K3', 'E3', 'PG', 2022, false,
         '4300001', 'ALFAVILLE', 'RS', 'SECRETARIA DO ESTADO', '333', 'publico_estadual',
         'estadual', 500.00, false, 500.00, false),
        ('r4', 'ana-alfa', 'ANA ALFA', 'INDIVIDUAL', 'P4', '4/2019', 'K4', 'E4', 'PG', 2019, false,
         '4300003', 'GAMA', 'RS', 'MUNICIPIO DE GAMA', '444', 'publico_municipal',
         'municipal', 0.00, false, 0.00, true),
        ('r5', 'bruno-beta', 'BRUNO BETA', 'INDIVIDUAL', 'P2', '2/2021', 'K5', 'E5', 'PG', 2021, true,
         '4300002', 'BETAVILLE', 'RS', 'MUNICIPIO DE BETAVILLE', '222', 'publico_municipal',
         'municipal', 150.00, false, 100.00, false),
        ('r6', 'bruno-beta', 'BRUNO BETA', 'INDIVIDUAL', 'P5', '5/2018', 'K6', 'E6', 'PG', 2018, true,
         '4300002', 'BETAVILLE', 'RS', 'MUNICIPIO DE BETAVILLE', '222', 'publico_municipal',
         'municipal', 300.00, false, 300.00, false),
        ('r7', 'com-saude', 'COM. SAUDE', 'COMISSAO', 'P2', '2/2021', 'K7', 'E7', 'PG', 2021, false,
         '4300002', 'BETAVILLE', 'RS', 'MUNICIPIO DE BETAVILLE', '222', 'publico_municipal',
         'municipal', 100.00, false, 100.00, false),
        ('r8', '', NULL, 'SEM TIPO', 'P6', '6/2020', 'K8', 'E8', 'PG', 2020, false,
         '4300001', 'ALFAVILLE', 'RS', 'MUNICIPIO DE ALFAVILLE', '111', 'publico_municipal',
         'municipal', 50.00, false, 50.00, false)
        """
    )
    con.execute(
        "CREATE TABLE core.emendas_atribuidas (id_proposta VARCHAR, numero_emenda VARCHAR, "
        "partido VARCHAR, origem_do_partido VARCHAR)"
    )
    con.execute(
        """
        INSERT INTO core.emendas_atribuidas VALUES
        ('P1', 'E1', 'PT', 'automatico'), ('P2', 'E2', 'PT', 'automatico'),
        ('P3', 'E3', 'PT', 'automatico'), ('P4', 'E4', 'PT', 'automatico'),
        ('P2', 'E5', 'PP', 'automatico'), ('P5', 'E6', 'PP', 'automatico'),
        ('P2', 'E7', 'SEM PARTIDO ATRIBUIVEL', 'coletiva'),
        ('P6', 'E8', 'NAO IDENTIFICADO', 'sem_correspondencia')
        """
    )
    con.execute(
        "CREATE TABLE core.propostas (id_proposta VARCHAR, situacao_proposta VARCHAR, "
        "objeto_proposta VARCHAR)"
    )
    con.execute(
        """
        INSERT INTO core.propostas VALUES
        ('P1', 'Aprovada', 'Pavimentacao'), ('P2', 'Aprovada', 'Posto de saude'),
        ('P3', 'Em analise', 'Rodovia estadual'), ('P4', 'Aprovada', 'Praca'),
        ('P5', 'Aprovada', 'Quadra'), ('P6', 'Aprovada', 'Escola')
        """
    )
    con.execute(
        "CREATE TABLE core.convenios (id_proposta VARCHAR, numero_convenio VARCHAR, "
        "situacao_convenio VARCHAR)"
    )
    # P1 com DOIS convênios: o join precisa agregar antes, senão a emenda dobra.
    con.execute(
        """
        INSERT INTO core.convenios VALUES
        ('P1', 'C1', 'Concluido'), ('P1', 'C1b', 'Concluido'),
        ('P2', 'C2', 'Em execucao'), ('P4', 'C4', 'Concluido'),
        ('P5', 'C5', 'Em execucao')
        """
    )
    con.execute(
        "CREATE TABLE mart.execucao_por_convenio (numero_convenio VARCHAR, "
        "id_proposta VARCHAR, valor_desembolsado_eventos DECIMAL(38,2))"
    )
    con.execute(
        """
        INSERT INTO mart.execucao_por_convenio VALUES
        ('C1', 'P1', 60.00), ('C1b', 'P1', 20.00),
        ('C2', 'P2', 400.00), ('C4', 'P4', 10.00), ('C5', 'P5', 0.00)
        """
    )
    con.close()
    (pasta / "final_status.json").write_text(
        json.dumps(
            {"status": "APPROVED", "gate_error_count": 0, "run_id": "rs-teste",
             "source_rows": 8, "municipalities": 3, "proposals": 6}
        ),
        encoding="utf-8",
    )
    return banco


@pytest.fixture
def analise(tmp_path: Path) -> AnalisePorParlamentar:
    return AnalisePorParlamentar(TransferegovWarehouse(_warehouse(tmp_path)))


def _por_slug(ranking: dict) -> dict[str, dict]:
    return {item["parlamentar_slug"]: item for item in ranking["items"]}


# --------------------------------------------------------------------------
# Dupla contagem e rateio
# --------------------------------------------------------------------------


def test_proposta_com_dois_convenios_nao_duplica_a_emenda(analise):
    resumo = analise.resumo(A, Recorte(ano_min=2020, ano_max=2020))
    totais = resumo["totais"]
    assert totais["registros"] == 1
    assert totais["valor_assinado"] == Decimal("100.00")
    # 60 + 20 do convênio, uma vez só — não 80 x 2 convênios x 2 desembolsos.
    assert totais["desembolso_atribuido"] == Decimal("80.00")
    assert totais["percentual_execucao"] == pytest.approx(0.8)


def test_rateio_proporcional_entre_tres_autores_fecha_com_o_convenio(analise):
    recorte = Recorte(ano_min=2021, ano_max=2021)
    a = analise.resumo(A, recorte)["totais"]["desembolso_atribuido"]
    b = analise.resumo(B, recorte)["totais"]["desembolso_atribuido"]
    c = analise.resumo(COM, recorte)["totais"]["desembolso_atribuido"]
    assert (a, b, c) == (Decimal("200.00"), Decimal("100.00"), Decimal("100.00"))
    assert a + b + c == Decimal("400.00")


def test_metrica_cadastrado_muda_base_rateio_e_percentual(analise):
    recorte = Recorte(ano_min=2021, ano_max=2021, metrica="cadastrado")
    a = analise.resumo(A, recorte)["totais"]
    b = analise.resumo(B, recorte)["totais"]
    # Cadastrado em P2: A 150, B 150, comissão 100 = 400 -> A e B recebem 150.
    assert a["valor_base"] == Decimal("150.00")
    assert a["desembolso_atribuido"] == Decimal("150.00")
    assert b["desembolso_atribuido"] == Decimal("150.00")
    assert a["percentual_execucao"] == pytest.approx(1.0)
    assert a["valor_assinado"] == Decimal("200.00")  # segue separado


def test_janela_recorta_o_numerador_mas_nao_o_cofinanciamento(analise):
    # Com ano_min=2021 o cofinanciamento de P2 continua 400 (A 200, B 100,
    # comissão 100): A segue com metade do desembolso.
    totais = analise.resumo(A, Recorte(ano_min=2021))["totais"]
    assert totais["valor_assinado"] == Decimal("700.00")
    assert totais["desembolso_atribuido"] == Decimal("200.00")


# --------------------------------------------------------------------------
# Nulos e zeros confirmados
# --------------------------------------------------------------------------


def test_zero_confirmado_tem_percentual_nulo_e_nao_zero(analise):
    linhas = analise.propostas(A, Recorte(), ibge_code="4300003")["items"]
    assert len(linhas) == 1
    linha = linhas[0]
    assert linha["valor_zero_confirmado"] is True
    assert linha["valor_assinado"] == Decimal("0.00")
    assert linha["desembolso_atribuido"] is None
    assert linha["percentual_execucao"] is None


def test_sem_convenio_e_sem_desembolso_ficam_nulos(analise):
    por_ibge = {
        item["cod_municipio_ibge"]: item
        for item in analise.propostas(B, Recorte())["items"]
    }
    # B tem duas linhas em 4300002; a de P5 é convênio sem desembolso.
    p5 = next(i for i in analise.propostas(B, Recorte(), q="quadra")["items"])
    assert p5["estado_desembolso"] == "sem_desembolso"
    assert p5["desembolso_atribuido"] is None
    assert p5["percentual_execucao"] is None
    p3 = analise.propostas(A, Recorte(), desembolso="sem_convenio")["items"]
    assert [i["id_proposta"] for i in p3] == ["P3"]
    assert p3[0]["desembolso_atribuido"] is None
    assert por_ibge  # o dicionário existe: só garante que a busca não quebrou


def test_parlamentar_sem_dados_no_periodo_responde_sem_inventar_zeros(analise):
    resumo = analise.resumo(A, Recorte(ano_min=2018, ano_max=2018))
    assert resumo is not None
    assert resumo["sem_dados_no_periodo"] is True
    assert resumo["totais"] is None
    assert resumo["posicoes"] == {"geral": None, "individuais": None}
    assert resumo["parlamentar"]["nome"] == "ANA ALFA"
    evolucao = analise.evolucao(A, Recorte(ano_min=2018, ano_max=2018))
    assert evolucao["anos"] == []


def test_parlamentar_inexistente_e_none(analise):
    assert analise.resumo("ninguem", Recorte()) is None
    assert analise.municipios("ninguem", Recorte()) is None
    assert analise.evolucao("ninguem", Recorte()) is None
    assert analise.propostas("ninguem", Recorte()) is None
    assert analise.autoria("ninguem", Recorte()) is None
    assert analise.comparacao(A, "ninguem", Recorte()) is None


# --------------------------------------------------------------------------
# Ranking
# --------------------------------------------------------------------------


def test_ranking_lista_qualquer_parlamentar_e_exclui_registro_sem_autor(analise):
    ranking = analise.ranking(Recorte(), limit=50)
    slugs = set(_por_slug(ranking))
    assert slugs == {A, B, COM}
    assert "" not in slugs
    assert ranking["total"] == 3


def test_ranking_recalcula_posicoes_conforme_a_metrica_de_ordenacao(analise):
    por_valor = _por_slug(analise.ranking(Recorte(), ordenar="valor"))
    assert (por_valor[A]["posicao"], por_valor[B]["posicao"], por_valor[COM]["posicao"]) == (1, 2, 3)
    por_execucao = _por_slug(analise.ranking(Recorte(), ordenar="execucao"))
    # A: 280/800 = 0,35; B: 100/400 = 0,25; comissão: 100/100 = 1,0.
    assert por_execucao[COM]["posicao"] == 1
    assert por_execucao[A]["posicao"] == 2
    assert por_execucao[B]["posicao"] == 3
    por_municipios = _por_slug(analise.ranking(Recorte(), ordenar="municipios"))
    assert por_municipios[A]["municipios"] == 3
    assert por_municipios[A]["posicao"] == 1
    por_propostas = _por_slug(analise.ranking(Recorte(), ordenar="propostas"))
    assert por_propostas[A]["propostas"] == 4
    assert por_propostas[B]["posicao"] == 2


def test_ordenacao_desc_lista_a_posicao_um_primeiro(analise):
    desc = analise.ranking(Recorte(), ordenar="valor", order="desc")["items"]
    asc = analise.ranking(Recorte(), ordenar="valor", order="asc")["items"]
    assert desc[0]["posicao"] == 1
    assert asc[0]["posicao"] == 3


def test_busca_por_nome_nao_altera_a_posicao(analise):
    filtrado = analise.ranking(Recorte(), q="bruno")
    assert [i["parlamentar_slug"] for i in filtrado["items"]] == [B]
    assert filtrado["items"][0]["posicao"] == 2
    assert filtrado["total"] == 1


def test_filtros_de_partido_tipo_autoria_e_uf(analise):
    assert set(_por_slug(analise.ranking(Recorte(), partido="pt"))) == {A}
    assert set(_por_slug(analise.ranking(Recorte(tipo_autoria="individual")))) == {A, B}
    assert set(_por_slug(analise.ranking(Recorte(tipo_autoria="coletiva")))) == {COM}
    assert set(_por_slug(analise.ranking(Recorte(tipo_autoria="COMISSAO")))) == {COM}
    assert analise.ranking(Recorte(uf="sc"))["total"] == 0
    assert analise.ranking(Recorte(uf="rs"))["total"] == 3


def test_posicoes_geral_e_entre_individuais(analise):
    resumo = analise.resumo(B, Recorte(), ordenar="execucao")
    assert resumo["posicoes"]["geral"] == {"posicao": 3, "total": 3, "ordenar": "execucao"}
    assert resumo["posicoes"]["individuais"] == {"posicao": 2, "total": 2, "ordenar": "execucao"}
    comissao = analise.resumo(COM, Recorte())
    assert comissao["posicoes"]["individuais"] is None


def test_medias_sao_do_mesmo_recorte(analise):
    resumo = analise.resumo(A, Recorte(tipo_autoria="individual"))
    medias = resumo["medias"]
    assert medias["parlamentares"] == 2
    assert medias["valor_base"] == Decimal("600.00")  # (800 + 400) / 2


def test_filtros_disponiveis_vem_do_dado(analise):
    filtros = analise.filtros(Recorte())
    assert {p["partido"] for p in filtros["partidos"]} == {"PT", "PP", "SEM PARTIDO ATRIBUIVEL"}
    assert {t["tipo_parlamentar"] for t in filtros["tipos_parlamentar"]} == {"INDIVIDUAL", "COMISSAO"}
    assert [u["uf"] for u in filtros["ufs"]] == ["RS"]
    assert filtros["anos"] == {"min": 2018, "max": 2022}
    assert filtros["registros_sem_autor"]["registros"] == 1
    assert filtros["fonte"]["run_id"] == "rs-teste"
    assert set(filtros["metricas"]) == set(METRICAS)
    assert set(filtros["ordenacoes"]) == set(ORDENACOES)


# --------------------------------------------------------------------------
# Território
# --------------------------------------------------------------------------


def test_estadual_fica_fora_do_ranking_municipal_da_sede(analise):
    resultado = analise.municipios(A, Recorte())
    municipais = {m["cod_municipio_ibge"]: m for m in resultado["municipais"]}
    assert set(municipais) == {"4300001", "4300002", "4300003"}
    # Alfaville: só os 100 da emenda municipal, nunca os 500 estaduais.
    assert municipais["4300001"]["valor_assinado"] == Decimal("100.00")
    assert municipais["4300001"]["percentual_execucao"] == pytest.approx(0.8)
    estaduais = resultado["outros"]["estadual"]
    assert len(estaduais) == 1
    assert estaduais[0]["cod_municipio_ibge"] == "4300001"
    assert estaduais[0]["valor_assinado"] == Decimal("500.00")
    assert estaduais[0]["posicao"] is None
    assert resultado["outros"]["regional"] == []
    assert resultado["outros"]["sede_municipal"] == []
    assert resultado["outros"]["em_revisao"] == []


def test_ranking_municipal_tem_posicao_e_zero_confirmado_sem_percentual(analise):
    municipais = analise.municipios(A, Recorte())["municipais"]
    assert [m["posicao"] for m in municipais] == [1, 2, 3]
    assert municipais[0]["cod_municipio_ibge"] == "4300002"
    gama = municipais[2]
    assert gama["registros_zero_confirmado"] == 1
    assert gama["percentual_execucao"] is None


def test_evolucao_separa_as_quatro_series(analise):
    anos = analise.evolucao(A, Recorte())["anos"]
    por_ano = {a["ano_emenda"]: a for a in anos}
    assert set(por_ano) == {2019, 2020, 2021, 2022}
    assert por_ano[2021]["valor_cadastrado"] == Decimal("150.00")
    assert por_ano[2021]["valor_assinado"] == Decimal("200.00")
    assert por_ano[2021]["desembolso_atribuido"] == Decimal("200.00")
    assert por_ano[2021]["propostas"] == 1
    assert por_ano[2022]["desembolso_atribuido"] is None
    assert por_ano[2022]["percentual_execucao"] is None


# --------------------------------------------------------------------------
# Propostas
# --------------------------------------------------------------------------


def test_propostas_busca_filtra_ordena_e_pagina(analise):
    tudo = analise.propostas(A, Recorte(), ordenar="ano", order="asc")
    assert tudo["total"] == 4
    assert [i["ano_emenda"] for i in tudo["items"]] == [2019, 2020, 2021, 2022]
    assert tudo["teto_exportacao"] == TETO_PROPOSTAS
    pagina = analise.propostas(A, Recorte(), ordenar="ano", order="asc", offset=2, limit=1)
    assert [i["id_proposta"] for i in pagina["items"]] == ["P2"]
    # Busca sem acento e sem caixa: "Rodóvia" acha "Rodovia estadual".
    por_texto = analise.propostas(A, Recorte(), q="RODÓVIA estadual")
    assert [i["id_proposta"] for i in por_texto["items"]] == ["P3"]
    assert analise.propostas(A, Recorte(), q="nao existe")["total"] == 0
    assert analise.propostas(A, Recorte(), abrangencia="estadual")["total"] == 1
    assert analise.propostas(A, Recorte(), situacao_convenio="Concluido")["total"] == 2


def test_propostas_recusa_limite_acima_do_teto(analise):
    with pytest.raises(ValueError):
        analise.propostas(A, Recorte(), limit=TETO_PROPOSTAS + 1)


# --------------------------------------------------------------------------
# Autoria x apoio
# --------------------------------------------------------------------------


def test_autoria_direta_e_coletivas_nunca_se_somam(analise):
    autoria = analise.autoria(A, Recorte())
    direta = autoria["autoria_direta"]
    assert len(direta) == 1 and direta[0]["tipo_parlamentar"] == "INDIVIDUAL"
    assert direta[0]["valor_assinado"] == Decimal("800.00")
    coletivas = autoria["coletivas_nas_mesmas_propostas"]
    assert [c["parlamentar_slug"] for c in coletivas] == [COM]
    assert coletivas[0]["valor_assinado"] == Decimal("100.00")
    assert autoria["apoio_identificavel"] is False
    assert "apoiador" in autoria["limitacao"]
    # O resumo (autoria direta) não inclui os 100 da comissão.
    assert analise.resumo(A, Recorte())["totais"]["valor_assinado"] == Decimal("800.00")


def test_coletivas_respeitam_o_periodo_mas_nao_o_tipo_de_autoria(analise):
    sem = analise.autoria(A, Recorte(ano_min=2022))["coletivas_nas_mesmas_propostas"]
    assert sem == []
    com = analise.autoria(A, Recorte(tipo_autoria="individual"))
    assert [c["parlamentar_slug"] for c in com["coletivas_nas_mesmas_propostas"]] == [COM]


# --------------------------------------------------------------------------
# Comparação
# --------------------------------------------------------------------------


def test_comparacao_aplica_o_mesmo_recorte_aos_dois(analise):
    recorte = Recorte(ano_min=2021, ano_max=2021, uf="RS", tipo_autoria="individual", metrica="cadastrado")
    comparacao = analise.comparacao(A, B, recorte, ordenar="execucao")
    assert comparacao["a"]["criterios"] == comparacao["b"]["criterios"] == comparacao["criterios"]
    assert comparacao["criterios"]["metrica"] == "cadastrado"
    assert comparacao["criterios"]["tipo_autoria"] == "individual"
    assert comparacao["a"]["posicoes"]["geral"]["ordenar"] == "execucao"
    assert comparacao["a"]["totais"]["valor_base"] == Decimal("150.00")
    assert comparacao["b"]["totais"]["valor_base"] == Decimal("150.00")
    assert comparacao["a"]["medias"] == comparacao["b"]["medias"]


# --------------------------------------------------------------------------
# Consolidação de uma SELEÇÃO de parlamentares
#
# É a conta da barra de resumo do ranking, e é onde erra quem soma as linhas
# da tabela: contagem e valor seguem regras opostas. A fixture serve de prova
# porque A e B assinaram emendas para a MESMA proposta (P2), no MESMO município
# (4300002) — o encontro que a soma ingênua conta duas vezes.
# --------------------------------------------------------------------------


def test_consolidado_deduplica_contagens_mas_nunca_deduplica_valores(analise):
    recorte = Recorte(ano_min=2018)
    totais = analise.consolidado([A, B], recorte)["totais"]
    a = analise.resumo(A, recorte)["totais"]
    b = analise.resumo(B, recorte)["totais"]

    # P2 é dos dois: 4 + 2 propostas somadas dariam 6; distintas são 5.
    assert a["propostas"] + b["propostas"] == 6
    assert totais["propostas"] == 5
    # 4300002 é dos dois: 3 + 1 municípios somados dariam 4; distintos, 3.
    assert a["municipios"] + b["municipios"] == 4
    assert totais["municipios"] == 3
    assert totais["emendas"] == 6

    # Valor NÃO deduplica: cada autor tem a parcela dele na mesma proposta, e
    # apagar uma delas apagaria dinheiro do orçamento.
    assert totais["valor_assinado"] == a["valor_assinado"] + b["valor_assinado"]
    assert totais["valor_assinado"] == Decimal("1200.00")
    # Desembolso já chega rateado por proposta: somar entre autores é seguro.
    assert totais["desembolso_atribuido"] == a["desembolso_atribuido"] + b["desembolso_atribuido"]
    assert totais["desembolso_atribuido"] == Decimal("380.00")


def test_execucao_consolidada_e_razao_dos_totais_e_nao_media_dos_percentuais(analise):
    recorte = Recorte(ano_min=2018)
    totais = analise.consolidado([A, B], recorte)["totais"]
    a = analise.resumo(A, recorte)["totais"]["percentual_execucao"]
    b = analise.resumo(B, recorte)["totais"]["percentual_execucao"]

    assert (a, b) == (pytest.approx(0.35), pytest.approx(0.25))
    # A média simples daria 0,30 e trataria R$ 800 e R$ 400 como iguais.
    assert totais["percentual_execucao"] == pytest.approx(380 / 1200)
    assert totais["percentual_execucao"] != pytest.approx((a + b) / 2)


def test_consolidado_de_um_so_parlamentar_bate_com_o_resumo_dele(analise):
    recorte = Recorte(ano_min=2018)
    totais = analise.consolidado([A], recorte)["totais"]
    resumo = analise.resumo(A, recorte)["totais"]
    for campo in ("propostas", "municipios", "emendas", "registros"):
        assert totais[campo] == resumo[campo], campo
    assert totais["valor_base"] == resumo["valor_base"]
    assert totais["desembolso_atribuido"] == resumo["desembolso_atribuido"]


def test_consolidado_separa_quem_ficou_sem_dados_no_recorte(analise):
    # Em 2020 só A tem registro; B não vira zero, vira ausência declarada.
    resposta = analise.consolidado([A, B], Recorte(ano_min=2020, ano_max=2020))
    assert resposta["slugs_com_dados"] == [A]
    assert resposta["slugs_sem_dados"] == [B]
    assert resposta["totais"]["parlamentares"] == 1


def test_consolidado_recusa_entrada_invalida(analise):
    with pytest.raises(ValueError):
        analise.consolidado([], Recorte())
    with pytest.raises(ValueError):
        analise.consolidado(["Paulo Paim"], Recorte())
    with pytest.raises(ValueError):
        normalizar_slugs([f"slug-{i}" for i in range(TETO_CONSOLIDADO + 1)])


def test_normalizar_slugs_deduplica_e_normaliza_caixa():
    assert normalizar_slugs([" ANA-ALFA ", "ana-alfa", "bruno-beta"]) == [A, B]


# --------------------------------------------------------------------------
# Validação e HTTP
# --------------------------------------------------------------------------


def test_slug_valido():
    assert slug_valido("paulo-paim")
    assert slug_valido("com-mista-plan-orc-e-fiscalizacao")
    assert not slug_valido("")
    assert not slug_valido("Paulo Paim")
    assert not slug_valido("a--b")
    assert not slug_valido("x' OR 1=1")


def test_recorte_invalido():
    with pytest.raises(ValueError):
        Recorte(metrica="pago").validar()
    with pytest.raises(ValueError):
        Recorte(ano_min=2022, ano_max=2020).validar()
    with pytest.raises(ValueError):
        Recorte(uf="RSS").validar()
    with pytest.raises(ValueError):
        AnalisePorParlamentar(None).ranking(Recorte(), ordenar="pago")  # type: ignore[arg-type]


def _cliente(database: Path):
    from fastapi.testclient import TestClient

    from app.config import Settings, get_settings
    from app.dependencies import get_auth_context
    from app.main import create_app

    app = create_app()
    app.dependency_overrides[get_auth_context] = lambda: object()
    app.dependency_overrides[get_settings] = lambda: Settings(
        transferegov_duckdb_path=database, transferegov_require_approved=True,
    )
    return TestClient(app)


def test_rotas_genericas_por_http(tmp_path: Path):
    cliente = _cliente(_warehouse(tmp_path))
    base = "/api/v1/emendas"
    recorte = {"ano_min": 2018, "uf": "RS", "tipo_autoria": "todos", "metrica": "assinado"}

    lista = cliente.get(f"{base}/parlamentares", params={**recorte, "ordenar": "execucao"})
    assert lista.status_code == 200, lista.text
    assert lista.json()["items"][0]["parlamentar_slug"] == COM
    assert lista.json()["criterios"]["metrica"] == "assinado"

    filtros = cliente.get(f"{base}/parlamentares/filtros", params=recorte)
    assert filtros.status_code == 200 and filtros.json()["anos"]["max"] == 2022

    for rota in ("resumo", "municipios", "evolucao", "propostas", "autoria"):
        resposta = cliente.get(f"{base}/parlamentares/{A}/{rota}", params=recorte)
        assert resposta.status_code == 200, (rota, resposta.text)
        assert resposta.json()["criterios"]["tipo_autoria"] == "todos"

    comparacao = cliente.get(f"{base}/comparacao", params={**recorte, "a": A, "b": B})
    assert comparacao.status_code == 200, comparacao.text
    assert comparacao.json()["a"]["parlamentar"]["slug"] == A

    consolidado = cliente.get(
        f"{base}/parlamentares/consolidado", params={**recorte, "slugs": f"{A},{B}"}
    )
    assert consolidado.status_code == 200, consolidado.text
    assert consolidado.json()["totais"]["propostas"] == 5
    assert consolidado.json()["criterios"]["metrica"] == "assinado"

    assert cliente.get(f"{base}/parlamentares/ninguem/resumo", params=recorte).status_code == 404
    assert cliente.get(f"{base}/parlamentares/Paulo%20Paim/resumo").status_code == 422
    assert cliente.get(f"{base}/comparacao", params={"a": A, "b": A}).status_code == 422
    assert (
        cliente.get(f"{base}/parlamentares/consolidado", params={"slugs": "Paulo Paim"}).status_code
        == 422
    )
    assert (
        cliente.get(f"{base}/parlamentares/consolidado", params={"slugs": " , "}).status_code == 422
    )
    assert cliente.get(f"{base}/parlamentares", params={"metrica": "pago"}).status_code == 422
    assert cliente.get(f"{base}/parlamentares", params={"ordenar": "pago"}).status_code == 422
    assert (
        cliente.get(f"{base}/parlamentares/{A}/propostas", params={"limit": TETO_PROPOSTAS + 1}).status_code
        == 422
    )
    assert (
        cliente.get(f"{base}/parlamentares", params={"ano_min": 2022, "ano_max": 2020}).status_code
        == 422
    )
