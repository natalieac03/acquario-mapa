"""ARQUIVO GERADO por scripts/aplicar_campanha.py a partir do campanha.conf.

Não edite à mão: para regerar, edite o campanha.conf e rode, na raiz,
python3 scripts/aplicar_campanha.py.

Identidade da candidatura e flexões de gênero para a API e o prompt do agente, que no
deploy sobem sem acesso a src/. Espelha src/config/candidata.ts.
"""

from __future__ import annotations

from typing import Final

NOME_COMPLETO: Final[str] = "Paulo Pimenta"
NOME_TRATAMENTO: Final[str] = "Pimenta"
MARCA: Final[str] = "PIMENTA"
PARTIDO: Final[str] = "PT"
GENERO: Final[str] = "M"

ELA: Final[str] = "ele"
DELA: Final[str] = "dele"
NELA: Final[str] = "nele"
