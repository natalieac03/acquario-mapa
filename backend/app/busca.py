"""Normalização de termos de busca, compartilhada pelo banco e pelo warehouse.

"goiania", "GOIÂNIA" e "goiânia" precisam achar o mesmo município: a coluna e o termo passam
pela MESMA normalização (NFKD sem combinantes, casefold, strip). E o termo do usuário entra
no LIKE como texto literal: o próprio escape, "%" e "_" são escapados, senão "100%" viraria
curinga. As consultas declaram ESCAPE_LIKE (a barra invertida) como escape.
"""

from __future__ import annotations

import unicodedata

ESCAPE_LIKE = "\\"


def normalizar_busca(texto: str) -> str:
    decomposto = unicodedata.normalize("NFKD", texto)
    sem_acento = "".join(c for c in decomposto if not unicodedata.combining(c))
    return sem_acento.casefold().strip()


def escapar_like(termo: str) -> str:
    return (
        termo.replace(ESCAPE_LIKE, ESCAPE_LIKE * 2)
        .replace("%", ESCAPE_LIKE + "%")
        .replace("_", ESCAPE_LIKE + "_")
    )


def padrao_contem(termo: str) -> str:
    return f"%{escapar_like(normalizar_busca(termo))}%"
