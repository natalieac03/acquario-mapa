"""ARQUIVO GERADO por scripts/aplicar_campanha.py a partir do campanha.conf.

Não edite à mão: para regerar, edite o campanha.conf e rode, na raiz,
python3 scripts/aplicar_campanha.py.

Configuração do estado para a API, que no deploy sobe só com backend/ e não enxerga
scripts/ nem src/: os fatos de scripts/estado.py e a caixa que valida coordenadas de
cadastro (mais justa que a de navegação do mapa). Pertencimento ao estado (CEP,
coordenada) mora aqui, nunca no schema. Espelha src/config/estado.ts e scripts/estado.py.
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

LATITUDE_MIN: Final[float] = -33.8
LATITUDE_MAX: Final[float] = -27.0
LONGITUDE_MIN: Final[float] = -57.7
LONGITUDE_MAX: Final[float] = -49.6
