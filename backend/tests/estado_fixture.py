"""Valores de teste DERIVADOS do estado da instalação.

Regra: teste do backend não escreve município à mão; importa daqui, e tudo acompanha o
`campanha.conf` na próxima troca de estado. Os códigos são sintéticos (prefixo do estado,
sete dígitos, nenhum município real): o que se testa é a rota, não o cadastro do IBGE.
Nomes com palavras DISTINTAS ("Alfa", não "A"/"B"): as rotas ordenam por nome e a busca é
por substring; BUSCA_SO_A casa só com NOME_A. As coordenadas são o centro da caixa do
estado e o meio entre centro e canto noroeste: dentro por construção, seja qual for o
estado. ibge_de_outro_estado nunca é desta instalação e evita escrever a sigla de um estado
real (se a instalação virasse aquele estado, o teste seria um falso verde silencioso).
"""

from __future__ import annotations

from app.estado import (
    CEP_PREFIXO,
    CODIGO_IBGE,
    LIMITE_LESTE,
    LIMITE_NORTE,
    LIMITE_OESTE,
    LIMITE_SUL,
    UF,
)

__all__ = [
    "UF",
    "IBGE_A",
    "IBGE_B",
    "NOME_A",
    "NOME_B",
    "BUSCA_SO_A",
    "TSE_A",
    "TSE_B",
    "CEP_A",
    "CEP_B",
    "LAT_CENTRO",
    "LNG_CENTRO",
    "LAT_NORTE",
    "LNG_OESTE",
    "ibge_de_outro_estado",
]

IBGE_A = f"{CODIGO_IBGE}00001"
IBGE_B = f"{CODIGO_IBGE}00002"
NOME_A = "Município Alfa"
NOME_B = "Município Beta"
BUSCA_SO_A = "alfa"
TSE_A = "93734"
TSE_B = "92215"

CEP_A = f"{CEP_PREFIXO}0010-000"
CEP_B = f"{CEP_PREFIXO}2010-000"

LAT_CENTRO = (LIMITE_NORTE + LIMITE_SUL) / 2
LNG_CENTRO = (LIMITE_OESTE + LIMITE_LESTE) / 2
LAT_NORTE = (LAT_CENTRO + LIMITE_NORTE) / 2
LNG_OESTE = (LNG_CENTRO + LIMITE_OESTE) / 2


def ibge_de_outro_estado() -> str:
    prefixo = "43" if CODIGO_IBGE != "43" else "52"
    return f"{prefixo}00001"
