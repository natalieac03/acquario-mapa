"""As regras de pertencimento ao estado precisam pertencer AO estado.

Regressão do sexto resquício do RS nesta base: o schema de cadastros validava
CEP começando com "9" e coordenadas entre -34 e -26 de latitude — faixas do
Rio Grande do Sul — com mensagem de erro falando de Goiás. Todo cadastro
goiano legítimo era rejeitado, e o defeito não quebrava teste nenhum porque
os testes usavam CEP sintético gaúcho.

Estes testes amarram as faixas ao estado configurado usando um fato que não
depende de ninguém digitar certo: a CAPITAL. Se as faixas de CEP não contêm
um CEP da capital, ou a caixa geográfica não contém as coordenadas dela, a
configuração está errada — seja qual for o estado.
"""

from __future__ import annotations

from app import estado

# CEP central e coordenadas da capital configurada. Ao trocar de estado,
# estes dois valores mudam junto com app/estado.py — o teste força o par a
# andar coerente.
CEP_DA_CAPITAL = 74_003_010  # Goiânia, Setor Central
CAPITAL_LATITUDE = -16.68
CAPITAL_LONGITUDE = -49.26


def test_faixas_de_cep_contem_a_capital() -> None:
    assert any(
        inicio <= CEP_DA_CAPITAL <= fim for inicio, fim in estado.CEP_FAIXAS
    ), "as faixas de CEP configuradas não contêm um CEP da própria capital"


def test_faixas_de_cep_rejeitam_o_estado_anterior() -> None:
    # 90000-000 é Porto Alegre. Se isto passar a ser aceito, o resquício
    # voltou.
    assert not any(inicio <= 90_000_000 <= fim for inicio, fim in estado.CEP_FAIXAS)


def test_caixa_geografica_contem_a_capital() -> None:
    assert estado.LATITUDE_MIN <= CAPITAL_LATITUDE <= estado.LATITUDE_MAX
    assert estado.LONGITUDE_MIN <= CAPITAL_LONGITUDE <= estado.LONGITUDE_MAX


def test_caixa_geografica_rejeita_porto_alegre() -> None:
    assert not (
        estado.LATITUDE_MIN <= -30.03 <= estado.LATITUDE_MAX
        and estado.LONGITUDE_MIN <= -51.23 <= estado.LONGITUDE_MAX
    )
