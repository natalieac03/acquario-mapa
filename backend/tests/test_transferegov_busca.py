"""Regressões da busca de emendas — a única rota de emenda que devolve o GRÃO.

Todo o resto do módulo de emendas soma; aqui a gente localiza, e localizar
tem armadilhas próprias que estes testes travam:

- **número de emenda não identifica emenda.** No RS são 1.428 números para
  4.635 emendas, e `20230001` sozinho reaparece em 22 chaves e 14 anos. Uma
  busca que devolvesse "a" emenda de um número estaria escolhendo uma das 22
  no escuro;
- **6 e 7 dígitos são ambíguos.** 304 números de convênio do RS coincidem com
  um `id_proposta`. Escolher um dos dois em silêncio faz a busca mentir sem
  avisar;
- **desembolso tem TRÊS estados, não dois.** "Proposta sem convênio" e
  "convênio sem desembolso registrado" são coisas diferentes, e nenhuma das
  duas é R$ 0,00 — o zero com cara de dado afirmaria uma execução que ninguém
  apurou;
- **o rateio no grão da emenda é estimativa quando a proposta tem mais de uma
  emenda.** A fonte só registra desembolso por CONVÊNIO; quando há uma emenda
  só na proposta (17.966 dos 18.706 registros no RS) o rateio é identidade,
  quando há mais (740) é repartição proporcional, e a tela precisa saber
  distinguir;
- **a sujeira conhecida não some.** Uma linha com `numero_emenda` = 'null'
  literal e 96 com `nome_parlamentar` NULL existem no cadastro, e filtrá-las
  fora mudaria os totais sem dizer a ninguém.
"""

from __future__ import annotations

import json
from decimal import Decimal
from pathlib import Path

import duckdb
import pytest

from app.transferegov import TransferegovWarehouse, WarehouseQueryError, WarehouseUnavailable


def _warehouse_busca(tmp_path: Path, *, com_colunas_de_autoria: bool = True) -> Path:
    """Warehouse mínimo com um caso-sentinela para cada armadilha acima.

    O desenho dos dados é o teste: cada proposta existe para exercitar UM
    comportamento, e os comentários dizem qual.
    """
    warehouse_dir = tmp_path / "warehouse"
    warehouse_dir.mkdir()
    database = warehouse_dir / "acquario_rs.duckdb"
    connection = duckdb.connect(str(database))
    for schema in ("core", "mart", "api"):
        connection.execute(f"CREATE SCHEMA {schema}")

    # Marts que a guarda de esquema geral exige antes de qualquer consulta.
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
    connection.execute(
        """
        CREATE TABLE mart.emendas_autoria_municipio (
            parlamentar_slug VARCHAR, nome_parlamentar VARCHAR,
            cod_municipio_ibge VARCHAR, ano_emenda INTEGER,
            municipio_proponente VARCHAR, valor_destinado_municipal DECIMAL(38,2)
        )
        """
    )

    colunas_de_autoria = (
        """
            registro_id VARCHAR, chave_emenda VARCHAR,
            codigo_programa_emenda VARCHAR, numero_proposta VARCHAR,
            identificador_proponente VARCHAR, nome_proponente VARCHAR,
            abrangencia_territorial VARCHAR, natureza_proponente VARCHAR,
            valor_emenda_assinada DECIMAL(38,2),
        """
        if com_colunas_de_autoria
        else ""
    )
    connection.execute(
        f"""
        CREATE TABLE core.emendas_relacoes (
            {colunas_de_autoria}
            parlamentar_slug VARCHAR, nome_parlamentar VARCHAR,
            tipo_parlamentar VARCHAR, numero_emenda VARCHAR,
            id_proposta VARCHAR, cod_municipio_ibge VARCHAR,
            municipio_proponente VARCHAR, ano_emenda INTEGER, impositiva BOOLEAN
        )
        """
    )
    connection.execute(
        """
        CREATE TABLE core.emendas_atribuidas (
            id_proposta VARCHAR, numero_emenda VARCHAR,
            partido VARCHAR, origem_do_partido VARCHAR
        )
        """
    )
    connection.execute(
        """
        CREATE TABLE core.propostas (
            id_proposta VARCHAR, situacao_proposta VARCHAR, objeto_proposta VARCHAR
        )
        """
    )
    connection.execute(
        """
        CREATE TABLE core.convenios (
            id_proposta VARCHAR, numero_convenio VARCHAR, situacao_convenio VARCHAR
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

    if com_colunas_de_autoria:
        connection.execute(
            """
            INSERT INTO core.emendas_relacoes
              (registro_id, chave_emenda, codigo_programa_emenda, numero_proposta,
               identificador_proponente, nome_proponente, abrangencia_territorial,
               natureza_proponente, valor_emenda_assinada, parlamentar_slug,
               nome_parlamentar, tipo_parlamentar, numero_emenda, id_proposta,
               cod_municipio_ibge, municipio_proponente, ano_emenda, impositiva)
            VALUES
            -- (A) COM DESEMBOLSO e rateio IDENTIDADE: única emenda da proposta.
            ('r-a', '1000000000001|20230001', '1000000000001', '1/2023',
             '00000000000001', 'MUNICIPIO DE SANTA MARIA', 'municipal',
             'publico_municipal', 200000.00, 'paulo-pimenta', 'PAULO PIMENTA',
             'INDIVIDUAL', '20230001', 'P1', '4316907', 'SANTA MARIA', 2023, true),

            -- (B) MESMO numero_emenda da (A), chave e autor diferentes: é o
            -- caso que obriga a busca por número a devolver LISTA.
            ('r-b', '2000000000002|20230001', '2000000000002', '2/2019',
             '00000000000002', 'MUNICIPIO DE TRES PASSOS', 'municipal',
             'publico_municipal', 100000.00, 'paulo-paim', 'PAULO PAIM',
             'INDIVIDUAL', '20230001', 'P2', '4321808', 'TRÊS PASSOS', 2019, false),

            -- (C) e (D) dividem a proposta P3: rateio ESTIMADO nas duas.
            ('r-c', '3000000000003|30300001', '3000000000003', '3/2021',
             '00000000000003', 'MUNICIPIO DE IJUI', 'municipal',
             'publico_municipal', 300000.00, 'paulo-pimenta', 'PAULO PIMENTA',
             'INDIVIDUAL', '30300001', 'P3', '4310496', 'IJUÍ', 2021, true),
            ('r-d', '4000000000004|40400001', '4000000000004', '3/2021',
             '00000000000003', 'MUNICIPIO DE IJUI', 'municipal',
             'publico_municipal', 100000.00, 'bohn-gass', 'BOHN GASS',
             'INDIVIDUAL', '40400001', 'P3', '4310496', 'IJUÍ', 2021, false),

            -- (E) CONVÊNIO SEM DESEMBOLSO registrado.
            ('r-e', '5000000000005|50500001', '5000000000005', '4/2022',
             '00000000000005', 'HOSPITAL DE CARIDADE', 'sede_municipal',
             'privado_filantropico', 500000.00, 'paulo-pimenta', 'PAULO PIMENTA',
             'INDIVIDUAL', '50500001', 'P4', '4314902', 'PORTO ALEGRE', 2022, false),

            -- (F) PROPOSTA SEM CONVÊNIO nenhum.
            ('r-f', '6000000000006|60600001', '6000000000006', '5/2024',
             '00000000000006', 'MUNICIPIO DE PELOTAS', 'municipal',
             'publico_municipal', 700000.00, 'paulo-pimenta', 'PAULO PIMENTA',
             'INDIVIDUAL', '60600001', 'P5', '4314407', 'PELOTAS', 2024, true),

            -- (G) SUJEIRA CONHECIDA: numero_emenda 'null' literal, autor sem
            -- nome e sem slug. Existe no cadastro e não pode ser escondida.
            ('r-g', '7000000000007|null', '7000000000007', '6/2010',
             '00000000000007', 'CONSORCIO INTERMUNICIPAL', 'regional',
             'consorcio_publico', 50000.00, '', NULL,
             'SEM TIPO', 'null', 'P6', '4300109', 'ALEGRETE', 2010, false),

            -- (H) AMBIGUIDADE 6-7 dígitos: esta proposta se chama '784407'…
            ('r-h', '8000000000008|80800001', '8000000000008', '7/2020',
             '00000000000008', 'MUNICIPIO DE CAXIAS DO SUL', 'municipal',
             'publico_municipal', 900000.00, 'paulo-paim', 'PAULO PAIM',
             'INDIVIDUAL', '80800001', '784407', '4305108', 'CAXIAS DO SUL', 2020, false),

            -- (I) …e o CONVÊNIO desta OUTRA proposta também se chama '784407'.
            ('r-i', '9000000000009|90900001', '9000000000009', '8/2020',
             '00000000000009', 'MUNICIPIO DE BAGE', 'municipal',
             'publico_municipal', 400000.00, 'bohn-gass', 'BOHN GASS',
             'INDIVIDUAL', '90900001', 'P9', '4301602', 'BAGÉ', 2020, false)
            """
        )
        connection.execute(
            """
            INSERT INTO core.emendas_atribuidas VALUES
            ('P1', '20230001', 'PT', 'automatico'),
            ('P2', '20230001', 'PT', 'automatico'),
            ('P3', '30300001', 'PT', 'automatico'),
            ('P3', '40400001', 'PT', 'automatico'),
            ('P4', '50500001', 'PT', 'automatico'),
            ('P5', '60600001', 'PT', 'automatico'),
            ('P6', 'null', 'SEM PARTIDO ATRIBUIVEL', 'coletiva'),
            ('784407', '80800001', 'PT', 'automatico'),
            ('P9', '90900001', 'PT', 'automatico')
            """
        )
        connection.execute(
            """
            INSERT INTO core.propostas VALUES
            ('P1', 'Proposta/Plano de Trabalho Aprovados', 'PAVIMENTACAO ASFALTICA'),
            ('P2', 'Proposta/Plano de Trabalho Aprovados', 'AQUISICAO DE EQUIPAMENTOS'),
            ('P3', 'Proposta/Plano de Trabalho Aprovados', 'REFORMA DE UNIDADE DE SAUDE'),
            ('P4', 'Proposta/Plano de Trabalho Aprovados', 'CUSTEIO HOSPITALAR'),
            ('P5', 'Proposta/Plano de Trabalho Enviado para Análise', 'CONSTRUCAO DE PRACA'),
            ('P6', 'Proposta/Plano de Trabalho Aprovados', 'GESTAO DE RESIDUOS'),
            ('784407', 'Proposta/Plano de Trabalho Aprovados', 'RECAPEAMENTO'),
            ('P9', 'Proposta/Plano de Trabalho Aprovados', 'ILUMINACAO PUBLICA')
            """
        )
        connection.execute(
            """
            INSERT INTO core.convenios VALUES
            ('P1', '111111', 'Prestação de Contas Concluída'),
            ('P2', '222222', 'Em execução'),
            ('P3', '333333', 'Em execução'),
            -- P4 tem convênio, mas nenhum evento de desembolso.
            ('P4', '444444', 'Aguardando Prestação de Contas'),
            -- P5 NÃO aparece aqui: é a proposta sem convênio.
            ('P6', '666666', 'Convênio Anulado'),
            ('784407', '777777', 'Em execução'),
            -- O convênio '784407' pertence a OUTRA proposta: é a colisão.
            ('P9', '784407', 'Em execução')
            """
        )
        connection.execute(
            """
            INSERT INTO mart.execucao_por_convenio VALUES
            ('P1', 150000.00),
            ('P2', 90000.00),
            -- P3 tem 400 mil em desembolso para 400 mil em emendas assinadas
            -- (300 mil da C + 100 mil da D): o rateio devolve 300/100.
            ('P3', 400000.00),
            -- P4: convênio existe, desembolso ZERO. Não é ausência de convênio
            -- nem é R$ 0,00 de execução apurada — é a terceira categoria.
            ('P4', 0.00),
            ('P6', 25000.00),
            ('784407', 800000.00),
            ('P9', 200000.00)
            """
        )
    connection.close()

    (warehouse_dir / "final_status.json").write_text(
        json.dumps(
            {
                "status": "APPROVED",
                "gate_error_count": 0,
                "run_id": "rs-busca-test",
                "source_rows": 9,
                "municipalities": 8,
                "proposals": 8,
            }
        ),
        encoding="utf-8",
    )
    return database


@pytest.fixture
def warehouse(tmp_path: Path) -> TransferegovWarehouse:
    return TransferegovWarehouse(_warehouse_busca(tmp_path), require_approved=True)


def _por_registro(resultado: dict) -> dict[str, dict]:
    return {item["registro_id"]: item for item in resultado["items"]}


# --------------------------------------------------------------------------
# Número de emenda ambíguo: LISTA, nunca detalhe
# --------------------------------------------------------------------------


def test_numero_de_emenda_devolve_lista_de_chaves(warehouse):
    """`20230001` casa duas emendas DIFERENTES — as duas têm de aparecer.

    Este é o comportamento que separa a busca de um "vá para". O número é
    reutilizado entre programas e anos; quem localiza uma emenda é a chave, e
    a escolha entre as candidatas é do usuário, não do motor.
    """
    resultado = warehouse.emendas_busca(q="20230001", ano_min=2010)

    assert resultado["total"] == 2
    chaves = {item["chave_emenda"] for item in resultado["items"]}
    assert chaves == {"1000000000001|20230001", "2000000000002|20230001"}
    # E o motor declara que leu como número de emenda, com a contagem.
    assert resultado["termo"]["interpretacoes"] == [
        {"campo": "numero_emenda", "rotulo": "Número da emenda", "total": 2}
    ]
    assert resultado["termo"]["texto_livre"] is False
    # Cada linha diz por onde casou: é o que a tela usa para rotular.
    assert all(item["casou_por"] == ["numero_emenda"] for item in resultado["items"])


def test_numero_de_emenda_lista_as_candidatas_para_escolher(warehouse):
    """As chaves distintas vêm juntas, fora da paginação de registros.

    Sem isto, as candidatas ficariam espalhadas pelas páginas de registros —
    no RS, `20230001` são 22 chaves em 116 registros, três páginas de 50 — e
    quem procurou não teria como escolher qual queria. A lista é o que torna
    a escolha possível.
    """
    resultado = warehouse.emendas_busca(q="20230001", ano_min=2010)

    assert resultado["emendas_distintas"] == 2
    candidatas = {item["chave_emenda"]: item for item in resultado["candidatas"]}
    assert set(candidatas) == {"1000000000001|20230001", "2000000000002|20230001"}
    # Cada candidata carrega o que DISTINGUE uma da outra.
    primeira = candidatas["1000000000001|20230001"]
    assert primeira["nome_parlamentar"] == "PAULO PIMENTA"
    assert primeira["primeiro_ano"] == 2023
    assert primeira["valor_destinado"] == Decimal("200000.00")


def test_registros_e_emendas_distintas_sao_numeros_diferentes(warehouse):
    """Uma emenda que rega várias propostas são vários REGISTROS.

    Confundir os dois faria "116 resultados" parecer 116 emendas. A contagem
    de emendas é sobre o resultado inteiro, não sobre a página.
    """
    resultado = warehouse.emendas_busca(ano_min=2010, limit=2)

    assert resultado["total"] == 9
    assert resultado["emendas_distintas"] == 9
    assert len(resultado["items"]) == 2  # a página é menor que os dois totais


def test_texto_livre_nao_oferece_candidatas(warehouse):
    """Em "hospital", a lista de chaves não é uma escolha — é outro resultado.

    A escolha só faz sentido quando o termo é um IDENTIFICADOR que casou mais
    de uma emenda. Oferecer 681 "candidatas" para uma palavra seria empilhar
    um segundo resultado em cima do primeiro.
    """
    resultado = warehouse.emendas_busca(q="municipio", ano_min=2010)

    assert resultado["termo"]["texto_livre"] is True
    assert resultado["emendas_distintas"] > 1
    assert resultado["candidatas"] == []


def test_termo_que_casa_uma_emenda_so_nao_pede_escolha(warehouse):
    """Não há o que escolher quando só há uma: a lista fica vazia."""
    resultado = warehouse.emendas_busca(q="1000000000001|20230001", ano_min=2010)

    assert resultado["emendas_distintas"] == 1
    assert resultado["candidatas"] == []


def test_chave_de_emenda_localiza_uma_so(warehouse):
    """A chave é o identificador de verdade: uma leitura, uma emenda."""
    resultado = warehouse.emendas_busca(q="1000000000001|20230001", ano_min=2010)

    assert resultado["total"] == 1
    assert resultado["items"][0]["nome_parlamentar"] == "PAULO PIMENTA"
    assert resultado["termo"]["interpretacoes"][0]["campo"] == "chave_emenda"


# --------------------------------------------------------------------------
# Ambiguidade de 6-7 dígitos: as duas leituras, rotuladas
# --------------------------------------------------------------------------


def test_seis_digitos_ambiguos_devolvem_as_duas_leituras(warehouse):
    """`784407` é um id_proposta E um numero_convenio de outra proposta.

    A busca não escolhe: aplica as duas leituras, declara a contagem de cada
    uma e marca em cada linha por qual delas ela entrou. Escolher uma em
    silêncio esconderia metade do resultado sem nenhum sinal na tela.
    """
    resultado = warehouse.emendas_busca(q="784407", ano_min=2010)

    assert resultado["total"] == 2
    assert resultado["termo"]["interpretacoes"] == [
        {"campo": "id_proposta", "rotulo": "Código da proposta", "total": 1},
        {"campo": "numero_convenio", "rotulo": "Número do convênio", "total": 1},
    ]
    por_registro = _por_registro(resultado)
    assert por_registro["r-h"]["casou_por"] == ["id_proposta"]
    assert por_registro["r-i"]["casou_por"] == ["numero_convenio"]


def test_leitura_sem_casamento_nao_entra_nas_interpretacoes(warehouse):
    """Leitura que o dado não confirma não aparece — nem como zero.

    `111111` tem forma de id_proposta e de número de convênio, mas só existe
    como convênio. Listar "Código da proposta · 0" convidaria o usuário a
    clicar num recorte vazio.
    """
    resultado = warehouse.emendas_busca(q="111111", ano_min=2010)

    assert [item["campo"] for item in resultado["termo"]["interpretacoes"]] == [
        "numero_convenio"
    ]
    assert resultado["total"] == 1


# --------------------------------------------------------------------------
# Três estados de desembolso
# --------------------------------------------------------------------------


def test_tres_estados_de_desembolso_e_nenhum_deles_e_zero(warehouse):
    """Com desembolso, convênio sem desembolso e proposta sem convênio.

    Os dois estados de ausência devolvem `valor_desembolsado_uniao` NULL, e
    não 0. É a regra que impede a tela de escrever "R$ 0,00 desembolsado"
    onde o que existe é "não há convênio" ou "não há evento registrado" —
    duas afirmações completamente diferentes de "a União não pagou nada".
    """
    resultado = warehouse.emendas_busca(ano_min=2010, limit=50)
    por_registro = _por_registro(resultado)

    com = por_registro["r-a"]
    assert com["estado_desembolso"] == "com_desembolso"
    assert com["valor_desembolsado_uniao"] == Decimal("150000.00")

    sem_evento = por_registro["r-e"]
    assert sem_evento["estado_desembolso"] == "sem_desembolso"
    assert sem_evento["numero_convenio"] == "444444"
    assert sem_evento["valor_desembolsado_uniao"] is None

    sem_convenio = por_registro["r-f"]
    assert sem_convenio["estado_desembolso"] == "sem_convenio"
    assert sem_convenio["numero_convenio"] is None
    assert sem_convenio["valor_desembolsado_uniao"] is None


def test_filtro_por_estado_de_desembolso_separa_os_tres(warehouse):
    """Filtrar por "sem desembolso" não pode varrer junto o "sem convênio"."""
    contagens = {
        estado: warehouse.emendas_busca(desembolso=estado, ano_min=2010)["total"]
        for estado in ("com_desembolso", "sem_desembolso", "sem_convenio")
    }

    assert contagens == {"com_desembolso": 7, "sem_desembolso": 1, "sem_convenio": 1}
    # A soma tem de fechar com a base: nenhum registro fica sem categoria.
    assert sum(contagens.values()) == warehouse.emendas_busca(ano_min=2010)["total"]


# --------------------------------------------------------------------------
# Rateio: identidade x estimativa
# --------------------------------------------------------------------------


def test_rateio_marcado_como_estimativa_quando_a_proposta_tem_mais_de_uma_emenda(
    warehouse,
):
    """A fonte só registra desembolso por CONVÊNIO, nunca por emenda.

    Na proposta P3 há duas emendas (300 mil + 100 mil) para 400 mil de
    desembolso: o número por emenda é repartição proporcional, e as duas
    linhas saem marcadas. Na P1 há uma emenda só, e o "rateio" é a identidade
    — o valor é o do próprio convênio, sem estimativa nenhuma.
    """
    resultado = warehouse.emendas_busca(ano_min=2010, limit=50)
    por_registro = _por_registro(resultado)

    estimada = por_registro["r-c"]
    assert estimada["rateio_estimado"] is True
    assert estimada["registros_na_proposta"] == 2
    assert estimada["valor_desembolsado_uniao"] == Decimal("300000.00")
    assert por_registro["r-d"]["rateio_estimado"] is True
    assert por_registro["r-d"]["valor_desembolsado_uniao"] == Decimal("100000.00")

    identidade = por_registro["r-a"]
    assert identidade["rateio_estimado"] is False
    assert identidade["registros_na_proposta"] == 1

    # O critério vai declarado na resposta: trocar a regra nunca é silencioso.
    assert resultado["criterio_rateio"] == "proporcional_emenda_assinada_por_proposta"


def test_rateio_das_linhas_soma_o_desembolso_da_proposta(warehouse):
    """A repartição não pode criar nem sumir com dinheiro."""
    resultado = warehouse.emendas_busca(ano_min=2010, limit=50)
    da_p3 = [
        item["valor_desembolsado_uniao"]
        for item in resultado["items"]
        if item["id_proposta"] == "P3"
    ]

    assert sum(da_p3) == Decimal("400000.00")


# --------------------------------------------------------------------------
# Sujeira conhecida
# --------------------------------------------------------------------------


def test_sujeira_conhecida_aparece_como_o_que_e(warehouse):
    """Emenda com `numero_emenda` 'null' e autor sem nome continuam na lista.

    Filtrar essas linhas fora "limparia" a tela mudando os totais sem dizer a
    ninguém. Elas aparecem como o que são: o motor devolve o valor cru, e é a
    tela que escreve "sem número informado" / "autor não informado".
    """
    resultado = warehouse.emendas_busca(ano_min=2010, limit=50)
    por_registro = _por_registro(resultado)

    suja = por_registro["r-g"]
    assert suja["numero_emenda"] == "null"
    assert suja["nome_parlamentar"] is None
    assert suja["tipo_parlamentar"] == "SEM TIPO"
    assert suja["parlamentar_slug"] == ""
    # E o valor destinado dela continua contando.
    assert suja["valor_destinado"] == Decimal("50000.00")


# --------------------------------------------------------------------------
# Texto livre e filtros combinados
# --------------------------------------------------------------------------


def test_texto_livre_ignora_acento(warehouse):
    """181 dos 497 municípios do RS têm acento no cadastro; ninguém digita.

    "tres passos" tem de achar "TRÊS PASSOS", e o caminho de texto livre tem
    de se declarar como tal — a tela mostra "Texto livre" em vez de fingir
    que reconheceu um identificador.
    """
    resultado = warehouse.emendas_busca(q="tres passos", ano_min=2010)

    assert resultado["total"] == 1
    assert resultado["items"][0]["municipio_proponente"] == "TRÊS PASSOS"
    assert resultado["termo"]["texto_livre"] is True
    # As leituras vêm por CAMPO, não como um "texto livre" anônimo: aqui o
    # termo casa tanto o nome do município quanto o do proponente
    # ("MUNICIPIO DE TRES PASSOS"), e a tela mostra as duas.
    assert resultado["termo"]["interpretacoes"] == [
        {"campo": "municipio_proponente", "rotulo": "Município", "total": 1},
        {"campo": "nome_proponente", "rotulo": "Proponente", "total": 1},
    ]
    # E com acento também, para o mesmo resultado.
    assert warehouse.emendas_busca(q="TRÊS PASSOS", ano_min=2010)["total"] == 1


def test_texto_livre_procura_no_objeto_da_proposta(warehouse):
    resultado = warehouse.emendas_busca(q="hospitalar", ano_min=2010)

    assert resultado["total"] == 1
    assert resultado["items"][0]["id_proposta"] == "P4"


def test_numero_inexistente_cai_para_texto_livre(warehouse):
    """Um identificador que não existe não devolve "0 resultados" seco.

    Ainda tenta como palavra — é o que salva quem colou um número que na
    verdade aparece no objeto da proposta.
    """
    resultado = warehouse.emendas_busca(q="99999999", ano_min=2010)

    assert resultado["termo"]["texto_livre"] is True
    assert resultado["total"] == 0


def test_filtro_por_municipio_e_faixa_de_valor(warehouse):
    """Filtros combinam por AND, e a faixa é sobre o valor DESTINADO."""
    assert warehouse.emendas_busca(ibge_code="4310496", ano_min=2010)["total"] == 2

    faixa = warehouse.emendas_busca(
        ibge_code="4310496", valor_min=200000, ano_min=2010
    )
    assert faixa["total"] == 1
    assert faixa["items"][0]["registro_id"] == "r-c"

    # Faixa INCLUSIVA nas duas pontas: r-a está exatamente no piso
    # (R$ 200.000,00) e r-e exatamente no teto (R$ 500.000,00).
    combinado = warehouse.emendas_busca(
        valor_min=200000, valor_max=500000, ano_min=2010
    )
    assert {item["registro_id"] for item in combinado["items"]} == {
        "r-a",
        "r-c",
        "r-e",
        "r-i",
    }


def test_filtro_por_parlamentar_usa_o_slug(warehouse):
    """O contrato recebe o NOME; o filtro casa pelo slug, como as outras rotas."""
    assert warehouse.emendas_busca(parlamentar="Paulo Pimenta", ano_min=2010)["total"] == 4
    assert warehouse.emendas_busca(parlamentar="PAULO PIMENTA", ano_min=2010)["total"] == 4


def test_janela_temporal_recorta_a_busca(warehouse):
    """Sem `ano_min` vale o piso padrão (2018), como no resto das emendas."""
    assert warehouse.emendas_busca()["total"] == 8  # 2018+ deixa a de 2010 fora
    assert warehouse.emendas_busca(ano_min=2010)["total"] == 9
    assert warehouse.emendas_busca(ano_min=2010, ano_max=2019)["total"] == 2


def test_paginacao_e_ordenacao(warehouse):
    primeira = warehouse.emendas_busca(
        ano_min=2010, limit=2, offset=0, sort_by="valor", order="desc"
    )
    segunda = warehouse.emendas_busca(
        ano_min=2010, limit=2, offset=2, sort_by="valor", order="desc"
    )

    assert primeira["total"] == segunda["total"] == 9
    assert [item["valor_destinado"] for item in primeira["items"]] == [
        Decimal("900000.00"),
        Decimal("700000.00"),
    ]
    assert segunda["items"][0]["valor_destinado"] == Decimal("500000.00")


def test_ordenacao_invalida_nao_chega_ao_sql(warehouse):
    with pytest.raises(WarehouseQueryError):
        warehouse.emendas_busca(sort_by="valor; DROP TABLE core.emendas_relacoes")


def test_resposta_declara_o_teto_de_exportacao(warehouse):
    """O teto é do motor, não da tela: quem exporta precisa saber onde para."""
    assert warehouse.emendas_busca(ano_min=2010)["teto_exportacao"] == 5000


# --------------------------------------------------------------------------
# Detalhe
# --------------------------------------------------------------------------


def test_detalhe_reune_as_propostas_da_emenda(warehouse):
    detalhe = warehouse.emenda_detalhe("1000000000001|20230001")

    assert detalhe["nome_parlamentar"] == "PAULO PIMENTA"
    assert detalhe["partido"] == "PT"
    assert detalhe["valor_destinado"] == Decimal("200000.00")
    assert detalhe["valor_desembolsado_uniao"] == Decimal("150000.00")
    assert detalhe["quantidade_registros"] == 1
    assert detalhe["quantidade_propostas"] == 1
    assert detalhe["quantidade_municipios"] == 1
    assert len(detalhe["propostas"]) == 1
    assert detalhe["criterio_rateio"] == "proporcional_emenda_assinada_por_proposta"


def test_detalhe_conta_os_tres_estados_de_desembolso(warehouse):
    """As contagens por estado ficam no cabeçalho, para a tela não somar nada."""
    detalhe = warehouse.emenda_detalhe("5000000000005|50500001")

    assert detalhe["registros_com_desembolso"] == 0
    assert detalhe["registros_sem_desembolso"] == 1
    assert detalhe["registros_sem_convenio"] == 0
    # Nenhum desembolso apurado: NULL, jamais R$ 0,00.
    assert detalhe["valor_desembolsado_uniao"] is None


def test_detalhe_de_emenda_sem_convenio_nao_inventa_zero(warehouse):
    detalhe = warehouse.emenda_detalhe("6000000000006|60600001")

    assert detalhe["registros_sem_convenio"] == 1
    assert detalhe["valor_desembolsado_uniao"] is None
    assert detalhe["valor_destinado"] == Decimal("700000.00")


def test_detalhe_marca_quantos_registros_sao_estimativa(warehouse):
    detalhe = warehouse.emenda_detalhe("3000000000003|30300001")

    assert detalhe["quantidade_registros"] == 1
    assert detalhe["registros_rateio_estimado"] == 1
    assert detalhe["propostas"][0]["rateio_estimado"] is True


def test_detalhe_inexistente_devolve_none(warehouse):
    assert warehouse.emenda_detalhe("0000000000000|00000000") is None
    assert warehouse.emenda_detalhe("") is None


# --------------------------------------------------------------------------
# Guarda de esquema
# --------------------------------------------------------------------------


def test_warehouse_sem_colunas_de_autoria_falha_com_instrucao(tmp_path: Path):
    """503 instrutivo em vez de BinderException virando 500 sem corpo.

    A busca desce ao grão e depende das colunas de identificação que só
    existem a partir da linhagem de autoria. Contra um banco anterior, o erro
    cru do DuckDB chegava na tela como "status 500", que não aponta para
    solução nenhuma.
    """
    database = _warehouse_busca(tmp_path, com_colunas_de_autoria=False)
    warehouse = TransferegovWarehouse(database, require_approved=True)

    with pytest.raises(WarehouseUnavailable) as erro:
        warehouse.emendas_busca(q="20230001")

    mensagem = str(erro.value)
    assert "chave_emenda" in mensagem
    assert "acquario-data" in mensagem


# --------------------------------------------------------------------------
# Porta da frente: HTTP
# --------------------------------------------------------------------------


def _cliente(database: Path):
    from fastapi.testclient import TestClient

    from app.config import Settings, get_settings
    from app.dependencies import get_auth_context
    from app.main import create_app

    app = create_app()
    app.dependency_overrides[get_auth_context] = lambda: object()
    app.dependency_overrides[get_settings] = lambda: Settings(
        transferegov_duckdb_path=database,
        transferegov_require_approved=True,
    )
    return TestClient(app)


def test_rota_de_busca_responde_por_http(tmp_path: Path):
    cliente = _cliente(_warehouse_busca(tmp_path))

    resposta = cliente.get(
        "/api/v1/transferegov/emendas/busca", params={"q": "20230001", "ano_min": 2010}
    )

    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    assert corpo["total"] == 2
    assert corpo["termo"]["interpretacoes"][0]["campo"] == "numero_emenda"
    assert corpo["teto_exportacao"] == 5000


def test_rota_de_busca_nunca_trunca_em_silencio(tmp_path: Path):
    """Pedir mais que o teto é 422, não uma página cortada sem aviso."""
    cliente = _cliente(_warehouse_busca(tmp_path))

    assert (
        cliente.get(
            "/api/v1/transferegov/emendas/busca", params={"limit": 5001}
        ).status_code
        == 422
    )
    assert (
        cliente.get(
            "/api/v1/transferegov/emendas/busca", params={"limit": 5000}
        ).status_code
        == 200
    )


def test_rota_de_busca_recusa_ordenacao_desconhecida(tmp_path: Path):
    cliente = _cliente(_warehouse_busca(tmp_path))

    resposta = cliente.get(
        "/api/v1/transferegov/emendas/busca", params={"sort_by": "rm -rf"}
    )

    assert resposta.status_code == 422


def test_rota_de_detalhe_responde_e_404(tmp_path: Path):
    """A chave vai na URL codificada — o `|` vira %7C e volta inteiro."""
    cliente = _cliente(_warehouse_busca(tmp_path))

    resposta = cliente.get(
        "/api/v1/transferegov/emendas/1000000000001%7C20230001"
    )
    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["nome_parlamentar"] == "PAULO PIMENTA"

    assert (
        cliente.get("/api/v1/transferegov/emendas/0000000000000%7C00000000").status_code
        == 404
    )


def test_rotas_de_nome_fixo_nao_sao_engolidas_pelo_detalhe(tmp_path: Path):
    """Regressão de ordem de rota.

    `/emendas/{chave_emenda}` casa QUALQUER segmento. Declarada antes das
    rotas de nome fixo, ela engoliria `/emendas/resumo` e companhia, e a aba
    inteira passaria a responder 404 — uma quebra silenciosa que nenhum teste
    de busca pegaria.
    """
    cliente = _cliente(_warehouse_busca(tmp_path))

    # O que está sob teste é QUAL handler respondeu, não o que ele achou: este
    # warehouse de teste só tem o que a busca precisa, então os agregados
    # respondem 503 (marts ausentes). O 503 já prova o ponto — veio do handler
    # deles. Se `{chave_emenda}` os tivesse engolido, a resposta seria 404,
    # porque "resumo" não é chave de emenda nenhuma.
    for caminho in ("resumo", "municipios", "partidos", "parlamentares"):
        resposta = cliente.get(f"/api/v1/transferegov/emendas/{caminho}")
        assert resposta.status_code != 404, f"{caminho}: engolido pelo detalhe"

    assert cliente.get("/api/v1/transferegov/emendas/busca").status_code == 200
    # E o contraprova: um segmento que NÃO é rota de nome fixo cai no detalhe.
    assert cliente.get("/api/v1/transferegov/emendas/inexistente").status_code == 404


# --------------------------------------------------------------------------
# Termo que não casa nada: nunca some da consulta
# --------------------------------------------------------------------------


def test_termo_sem_casamento_nao_desaparece_da_consulta(warehouse):
    """Regressão do bug mais perigoso desta rota.

    `20230001` casa duas emendas, as duas do PT. Com o filtro de partido em
    outro valor, NENHUMA leitura do termo casa — e a versão anterior
    simplesmente omitia a cláusula do termo, devolvendo o recorte inteiro do
    partido como se a busca tivesse encontrado aquilo. Zero resultados é a
    resposta certa; a lista do partido inteiro é uma mentira silenciosa.
    """
    sem_termo = warehouse.emendas_busca(ano_min=2010, partido="SEM PARTIDO ATRIBUIVEL")
    assert sem_termo["total"] == 1

    com_termo = warehouse.emendas_busca(
        q="20230001", ano_min=2010, partido="SEM PARTIDO ATRIBUIVEL"
    )
    assert com_termo["total"] == 0
    assert com_termo["termo"]["interpretacoes"] == []


def test_texto_livre_declara_o_campo_que_casou(warehouse):
    """Cada campo de texto é uma leitura própria, com contagem própria.

    O caso real: procurar "pimenta" no RS devolve 403 registros — 402 pelo
    nome do parlamentar e 1 pelo objeto de uma proposta (uma ponte sobre o
    arroio Pimenta, de outro autor). Com um OR anônimo, o 403 se confundia
    com os 402 da candidatura. Separado por campo, a diferença fica à vista.
    """
    resultado = warehouse.emendas_busca(q="ijui", ano_min=2010)

    campos = {item["campo"]: item["total"] for item in resultado["termo"]["interpretacoes"]}
    assert campos == {"municipio_proponente": 2, "nome_proponente": 2}
    assert resultado["termo"]["texto_livre"] is True
    # E a linha diz por onde entrou.
    for item in resultado["items"]:
        assert set(item["casou_por"]) == {"municipio_proponente", "nome_proponente"}


# --------------------------------------------------------------------------
# Facetas
# --------------------------------------------------------------------------


def test_faceta_conta_cada_eixo_sem_o_proprio_filtro(warehouse):
    """Escolher um valor não pode zerar a contagem dos outros do mesmo eixo.

    É o que separa uma faceta de um beco sem saída: com "PT" escolhido, a
    contagem dos demais partidos tem de continuar mostrando o que eles
    devolveriam SE o usuário trocasse — senão a lista vira uma confirmação da
    escolha já feita.
    """
    livre = warehouse.emendas_facetas(ano_min=2010)
    com_partido = warehouse.emendas_facetas(ano_min=2010, partido="PT")

    def eixo(facetas, nome):
        return next(item for item in facetas["eixos"] if item["eixo"] == nome)

    # O eixo do próprio filtro continua íntegro.
    assert eixo(livre, "partido")["valores"] == eixo(com_partido, "partido")["valores"]
    # E os OUTROS eixos, sim, respondem ao filtro.
    assert (
        eixo(com_partido, "desembolso")["valores"][0]["registros"]
        < eixo(livre, "desembolso")["valores"][0]["registros"]
    )


def test_faixas_de_valor_sao_disjuntas(warehouse):
    """As bandas não podem se sobrepor nas bordas.

    Com bandas fechadas nos dois lados (`<= 100000` e `>= 100000`), uma emenda
    de exatamente R$ 100.000,00 contava nas duas e a soma das contagens
    passava do total — o usuário via faixas somando mais emendas do que
    existem.
    """
    facetas = warehouse.emendas_facetas(ano_min=2010)
    faixas = next(item for item in facetas["eixos"] if item["eixo"] == "valor")
    total = warehouse.emendas_busca(ano_min=2010)["total"]

    assert sum(item["registros"] for item in faixas["valores"]) == total
    # E cada faixa devolve como filtro exatamente o que prometeu contar.
    for item in faixas["valores"]:
        aplicada = warehouse.emendas_busca(
            ano_min=2010, valor_min=item["valor_min"], valor_max=item["valor_max"]
        )
        assert aplicada["total"] == item["registros"], item["valor"]


def test_faceta_respeita_o_termo(warehouse):
    """A contagem é sobre o recorte de verdade, termo incluído."""
    facetas = warehouse.emendas_facetas(q="20230001", ano_min=2010)
    desembolso = next(item for item in facetas["eixos"] if item["eixo"] == "desembolso")

    assert sum(item["registros"] for item in desembolso["valores"]) == 2


def test_faceta_nao_lista_municipio_nem_proponente(warehouse):
    """497 municípios e 1.181 proponentes não são filtro, são outro resultado.

    Esses dois se alcançam pela caixa de busca. Listá-los aqui encheria o
    painel com uma rolagem infinita que ninguém percorre.
    """
    eixos = {item["eixo"] for item in warehouse.emendas_facetas(ano_min=2010)["eixos"]}

    assert "municipio" not in eixos
    assert "proponente" not in eixos
    assert {"desembolso", "partido", "valor", "ano"} <= eixos


def test_filtro_por_natureza_do_proponente(warehouse):
    assert warehouse.emendas_busca(ano_min=2010, natureza="publico_municipal")["total"] == 7
    assert warehouse.emendas_busca(ano_min=2010, natureza="privado_filantropico")["total"] == 1


# --------------------------------------------------------------------------
# Panorama da candidatura
# --------------------------------------------------------------------------


def test_panorama_fecha_o_funil_com_o_total(warehouse):
    """O funil tem de somar exatamente o destinado. É o teste que impede a
    guia de mostrar três blocos que não fecham com o cabeçalho acima deles."""
    panorama = warehouse.emendas_panorama_parlamentar(
        parlamentar="Paulo Pimenta", ano_min=2010
    )

    assert panorama["totais"]["registros"] == 4
    assert panorama["totais"]["emendas"] == 4
    assert sum(item["registros"] for item in panorama["funil"]) == 4
    assert sum(item["valor_destinado"] for item in panorama["funil"]) == panorama[
        "totais"
    ]["valor_destinado"]


def test_panorama_devolve_as_duas_taxas(warehouse):
    """Duas taxas, dois denominadores — e a distância entre elas é o achado.

    Sobre o destinado total, mede quanto do assinado saiu do cofre. Sobre o
    que chegou a ter convênio com desembolso, mede se o que começou a andar
    andou. Mostrar só a primeira faz parecer que um terço se perdeu no
    pagamento, quando o dinheiro nem chegou lá.
    """
    panorama = warehouse.emendas_panorama_parlamentar(
        parlamentar="Paulo Pimenta", ano_min=2010
    )
    taxas = panorama["taxas"]

    # Destinado do Pimenta na fixture: 200k (com desembolso) + 300k (com
    # desembolso) + 500k (convênio parado) + 700k (sem convênio) = 1,7 mi.
    # Desembolsado: 150k + 300k = 450k.
    assert taxas["sobre_destinado_total"] == pytest.approx(450000 / 1700000)
    assert taxas["sobre_destinado_com_desembolso"] == pytest.approx(450000 / 500000)
    assert taxas["sobre_destinado_com_desembolso"] > taxas["sobre_destinado_total"]
    assert taxas["criterio_rateio"] == "proporcional_emenda_assinada_por_proposta"


def test_panorama_declara_o_recorte_da_taxa_municipal(warehouse):
    """A taxa por município usa numerador E denominador do MESMO conjunto.

    Este era o bloqueio declarado: a mart geral não distingue "destinado ao
    município" de "destinado a uma entidade sediada nele", e uma razão com
    universos diferentes nas duas pontas não significa nada. A decisão é
    recortar os dois lados para o poder público municipal e listar à parte o
    que ficou de fora — nunca diluí-lo na conta.
    """
    panorama = warehouse.emendas_panorama_parlamentar(
        parlamentar="Paulo Pimenta", ano_min=2010
    )
    recorte = panorama["recorte_municipal"]

    assert "poder público municipal" in recorte["criterio"]
    # A fixture tem uma emenda 'sede_municipal' (o hospital, 500k): ela fica
    # FORA do recorte e aparece declarada.
    fora = {item["abrangencia_territorial"] for item in recorte["fora_do_recorte"]}
    assert "sede_municipal" in fora
    assert "municipal" not in fora
    # E o destinado do recorte exclui exatamente esses 500k.
    assert recorte["valor_destinado"] == Decimal("1200000.00")


def test_panorama_nao_inventa_zero_onde_nao_ha_desembolso(warehouse):
    panorama = warehouse.emendas_panorama_parlamentar(
        parlamentar="Paulo Pimenta", ano_min=2010
    )
    por_estado = {
        item["estado_desembolso"]: item for item in panorama["funil"]
    }

    assert por_estado["sem_convenio"]["valor_desembolsado_uniao"] is None
    assert por_estado["sem_desembolso"]["valor_desembolsado_uniao"] is None


def test_panorama_compara_pares_por_legislatura(warehouse):
    """Sem controlar o tempo, um mandato longo aparece à frente só por durar.

    A comparação é contra a MEDIANA de cada legislatura, e a posição é dentro
    do bloco — não no acumulado da série, que premia quem esteve lá mais tempo.
    """
    panorama = warehouse.emendas_panorama_parlamentar(
        parlamentar="Paulo Pimenta", ano_min=2010
    )

    assert panorama["pares"], "autor individual tem de ter comparação"
    for bloco in panorama["pares"]:
        assert bloco["ultimo_ano"] >= bloco["primeiro_ano"]
        assert bloco["autores"] >= 1
        if bloco["posicao"] is not None:
            assert 1 <= bloco["posicao"] <= bloco["autores"]


def test_panorama_de_autor_inexistente(warehouse):
    assert (
        warehouse.emendas_panorama_parlamentar(parlamentar="Ninguem Aqui") is None
    )


def test_rota_de_panorama_e_facetas_por_http(tmp_path: Path):
    cliente = _cliente(_warehouse_busca(tmp_path))

    facetas = cliente.get(
        "/api/v1/transferegov/emendas/facetas", params={"ano_min": 2010}
    )
    assert facetas.status_code == 200, facetas.text
    assert any(item["eixo"] == "desembolso" for item in facetas.json()["eixos"])

    panorama = cliente.get(
        "/api/v1/transferegov/emendas/parlamentares/panorama",
        params={"parlamentar": "Paulo Pimenta", "ano_min": 2010},
    )
    assert panorama.status_code == 200, panorama.text
    assert panorama.json()["totais"]["emendas"] == 4

    ausente = cliente.get(
        "/api/v1/transferegov/emendas/parlamentares/panorama",
        params={"parlamentar": "Ninguem Aqui"},
    )
    assert ausente.status_code == 404
