"""As regras de pertencimento ao estado precisam pertencer AO estado.

Regressão dos resquícios de troca de estado nesta base (RS→GO deixou o sexto;
GO→RS quase deixou o sétimo): o schema de cadastros validava CEP e coordenada
de um estado com mensagem de erro falando de outro, e o defeito não quebrava
teste nenhum porque os testes usavam CEP sintético do estado certo.

Estes testes amarram as faixas ao estado configurado usando um fato que não
depende de ninguém digitar certo: a CAPITAL. Se as faixas de CEP não contêm
um CEP da capital, ou a caixa geográfica não contém as coordenadas dela, a
configuração está errada — seja qual for o estado. E o contrário também: as
faixas precisam REJEITAR as capitais dos outros estados já hospedados aqui,
para o resquício não voltar em silêncio.
"""

from __future__ import annotations

from app import estado

# Fatos independentes sobre cada capital — CEP central e coordenadas — que o
# teste compara com a configuração. De propósito, NADA aqui é lido de
# estado.py (seria tautológico): a tabela é a âncora externa, indexada pelo
# CAPITAL_NOME que o coringa declara. Ao trocar de estado no campanha.conf,
# basta a capital nova constar na tabela — nenhum literal de estado fica
# espalhado pelos testes.
CAPITAIS = {
    "Porto Alegre": {"cep": 90_010_150, "latitude": -30.03, "longitude": -51.23},
    "Goiânia": {"cep": 74_003_010, "latitude": -16.68, "longitude": -49.26},
}

CAPITAL = CAPITAIS[estado.CAPITAL_NOME]
OUTRAS_CAPITAIS = {
    nome: dados for nome, dados in CAPITAIS.items() if nome != estado.CAPITAL_NOME
}


def test_faixas_de_cep_contem_a_capital() -> None:
    assert any(
        inicio <= CAPITAL["cep"] <= fim for inicio, fim in estado.CEP_FAIXAS
    ), "as faixas de CEP configuradas não contêm um CEP da própria capital"


def test_faixas_de_cep_rejeitam_os_estados_anteriores() -> None:
    # Se o CEP de uma capital de instalação anterior passar a ser aceito, o
    # resquício voltou.
    for nome, dados in OUTRAS_CAPITAIS.items():
        assert not any(
            inicio <= dados["cep"] <= fim for inicio, fim in estado.CEP_FAIXAS
        ), f"as faixas de CEP aceitam {nome}, que não é do estado configurado"


def test_caixa_geografica_contem_a_capital() -> None:
    assert estado.LATITUDE_MIN <= CAPITAL["latitude"] <= estado.LATITUDE_MAX
    assert estado.LONGITUDE_MIN <= CAPITAL["longitude"] <= estado.LONGITUDE_MAX


def test_caixa_geografica_rejeita_as_outras_capitais() -> None:
    for nome, dados in OUTRAS_CAPITAIS.items():
        assert not (
            estado.LATITUDE_MIN <= dados["latitude"] <= estado.LATITUDE_MAX
            and estado.LONGITUDE_MIN <= dados["longitude"] <= estado.LONGITUDE_MAX
        ), f"a caixa geográfica contém {nome}, que não é do estado configurado"
