"""ARQUIVO GERADO por scripts/aplicar_campanha.py a partir do campanha.conf.

NAO EDITE A MAO: a proxima aplicacao sobrescreve.
"""

# Espelha src/config/candidata.ts para o runtime Python — a API e o prompt do
# agente leem daqui, porque no deploy o backend sobe sem acesso a src/.

from __future__ import annotations

from typing import Final

NOME_COMPLETO: Final[str] = "Paulo Pimenta"
NOME_TRATAMENTO: Final[str] = "Pimenta"
MARCA: Final[str] = "PIMENTA"
PARTIDO: Final[str] = "PT"
GENERO: Final[str] = "M"

# Flexoes de genero para prosa gerada no backend (prompt do agente).
ELA: Final[str] = "ele"
DELA: Final[str] = "dele"
NELA: Final[str] = "nele"
