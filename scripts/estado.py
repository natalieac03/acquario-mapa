"""ARQUIVO GERADO por scripts/aplicar_campanha.py a partir do campanha.conf.

Não edite à mão: para regerar, edite o campanha.conf e rode, na raiz,
python3 scripts/aplicar_campanha.py.

Configuração do estado para o ETL: sigla, nome, código IBGE, municípios esperados (os
processadores recusam uma base que não cubra exatamente esse número), capital e faixas
de CEP. Espelha src/config/estado.ts e backend/app/estado.py (um teste compara os três).
"""

from __future__ import annotations

from typing import Final

UF: Final[str] = "RS"
NOME: Final[str] = "Rio Grande do Sul"
DE_NOME: Final[str] = "do Rio Grande do Sul"
EM_NOME: Final[str] = "no Rio Grande do Sul"
CODIGO_IBGE: Final[str] = "43"

MUNICIPIOS: Final[int] = 497

CAPITAL_IBGE: Final[str] = "4314902"
CAPITAL_NOME: Final[str] = "Porto Alegre"

CEP_FAIXAS: Final[tuple[tuple[int, int], ...]] = (
    (90_000_000, 99_999_999),
)
