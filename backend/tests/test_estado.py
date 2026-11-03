"""As regras de pertencimento ao estado precisam pertencer AO estado.

As faixas de CEP e a caixa geográfica de app/estado.py são conferidas contra um fato que não
depende de ninguém digitar certo: os locais de votação da CAPITAL no snapshot do TSE
(src/data/polling/places-<uf>.json), com CEP e coordenadas de cada local. Se as faixas não
contêm os CEPs da capital, ou a caixa não contém os locais dela, a configuração está errada,
seja qual for o estado. Sem o snapshot de locais (ETL não rodado), esses dois pulam.
A configuração também não pode aceitar tudo: nem o país inteiro de CEPs, nem uma caixa do
tamanho do país.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from app import estado

PLACES = (
    Path(__file__).resolve().parents[2] / "src" / "data" / "polling"
    / f"places-{estado.UF.lower()}.json"
)


def _locais_da_capital() -> list[dict]:
    if not PLACES.is_file():
        pytest.skip(f"{PLACES.name} ausente: rode o gerar_dados.sh")
    locais = json.loads(PLACES.read_text(encoding="utf-8")).get("places") or []
    da_capital = [local for local in locais if str(local.get("ibgeCode")) == estado.CAPITAL_IBGE]
    if not da_capital:
        pytest.skip("o snapshot de locais não traz locais da capital")
    return da_capital


def test_faixas_de_cep_contem_os_ceps_da_capital() -> None:
    prefixos = {str(local["cep"])[:5] for local in _locais_da_capital() if local.get("cep")}
    assert prefixos, "nenhum local da capital tem CEP no snapshot"
    fora = sorted(
        prefixo
        for prefixo in prefixos
        if not any(inicio <= int(prefixo) * 1000 <= fim for inicio, fim in estado.CEP_FAIXAS)
    )
    assert not fora, f"CEPs da capital fora das faixas configuradas: {fora[:10]}"


def test_caixa_geografica_contem_os_locais_da_capital() -> None:
    pontos = [
        (local["latitude"], local["longitude"])
        for local in _locais_da_capital()
        if local.get("latitude") is not None and local.get("longitude") is not None
    ]
    assert pontos, "nenhum local da capital tem coordenada no snapshot"
    fora = [
        ponto
        for ponto in pontos
        if not (
            estado.LATITUDE_MIN <= ponto[0] <= estado.LATITUDE_MAX
            and estado.LONGITUDE_MIN <= ponto[1] <= estado.LONGITUDE_MAX
        )
    ]
    assert not fora, f"{len(fora)} de {len(pontos)} locais da capital fora da caixa: {fora[:3]}"


def test_faixas_de_cep_nao_cobrem_o_pais_inteiro() -> None:
    cobertos = sum(fim - inicio + 1 for inicio, fim in estado.CEP_FAIXAS)
    assert cobertos < 50_000_000, f"as faixas cobrem {cobertos:,} CEPs: metade do país ou mais"


def test_caixa_geografica_nao_e_do_tamanho_do_pais() -> None:
    assert estado.LATITUDE_MAX - estado.LATITUDE_MIN < 15
    assert estado.LONGITUDE_MAX - estado.LONGITUDE_MIN < 15
