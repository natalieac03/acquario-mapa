"""Valores de teste DERIVADOS do estado da instalação.

Existe porque os testes do backend estavam cheios de código do IBGE, CEP,
coordenada e nome de município de um estado que não é mais o desta instalação.
Passavam, porque a maioria das rotas não confere estado — até o dia em que uma
delas ganhou guarda (o cadastro de apoiadores confere CEP, coordenada e agora
código do IBGE) e dois testes ficaram vermelhos sem que nada no app estivesse
errado.

A regra daqui em diante: **teste do backend não escreve município à mão.**
Importa daqui, e tudo acompanha o `campanha.conf` sozinho na próxima troca.

Os códigos são sintéticos — têm o prefixo certo do estado e sete dígitos, mas
não correspondem a município real. Isso é de propósito: o que os testes exercem
é o comportamento das rotas, não o cadastro do IBGE.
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
# Nomes neutros e com palavras DISTINTAS: as rotas ordenam por nome e a busca
# de município é por substring, então "Município A" e "Município B" quebrariam
# tanto a ordenação (prefixo idêntico) quanto qualquer busca parcial.
NOME_A = "Município Alfa"
NOME_B = "Município Beta"
# Substring que casa só com NOME_A, para o teste de busca.
BUSCA_SO_A = "alfa"
TSE_A = "88013"
TSE_B = "85873"

CEP_A = f"{CEP_PREFIXO}0010-000"
CEP_B = f"{CEP_PREFIXO}2010-000"

# Centro da caixa delimitadora: dentro dela por construção, seja qual for o
# estado. O segundo ponto é a metade entre o centro e o canto noroeste — também
# dentro por construção, e distinto do primeiro.
LAT_CENTRO = (LIMITE_NORTE + LIMITE_SUL) / 2
LNG_CENTRO = (LIMITE_OESTE + LIMITE_LESTE) / 2
LAT_NORTE = (LAT_CENTRO + LIMITE_NORTE) / 2
LNG_OESTE = (LNG_CENTRO + LIMITE_OESTE) / 2


def ibge_de_outro_estado() -> str:
    """Um código municipal que NUNCA é desta instalação.

    Para testar as guardas de estado sem escrever a sigla de um estado real no
    teste — se a instalação um dia for aquele estado, o teste viraria um falso
    verde silencioso.
    """
    prefixo = "43" if CODIGO_IBGE != "43" else "52"
    return f"{prefixo}00001"
