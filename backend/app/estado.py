"""ARQUIVO GERADO por scripts/aplicar_campanha.py a partir do campanha.conf.

NAO EDITE A MAO: a proxima aplicacao sobrescreve.
"""

# Espelha src/config/estado.ts para o backend (container separado, sem src/).

from __future__ import annotations

from typing import Final

UF: Final[str] = "RS"
NOME: Final[str] = "Rio Grande do Sul"
MUNICIPIOS: Final[int] = 497
CAPITAL_NOME: Final[str] = "Porto Alegre"

# Faixas de CEP do estado (validação de endereço nos cadastros). NÃO são
# deriváveis do prefixo: GO, DF e TO dividem o dígito 7.
CEP_FAIXAS: Final[tuple[tuple[int, int], ...]] = (
    (90_000_000, 99_999_999),
)

# Retângulo do estado — sanidade de coordenadas em geocodificação.
LATITUDE_MIN: Final[float] = -33.9
LATITUDE_MAX: Final[float] = -26.9
LONGITUDE_MIN: Final[float] = -57.8
LONGITUDE_MAX: Final[float] = -49.5
