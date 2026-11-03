"""Escrita atômica compartilhada pelos processadores de dados.

escrever_atomico nunca deixa arquivo pela metade: grava num temporário no MESMO
diretório (os.replace só é atômico dentro do mesmo sistema de arquivos), ajusta
a permissão para 0644 (o build e o contêiner, com outro usuário, precisam ler o
JSON publicado) e só então troca. Qualquer falha remove o temporário; depois de
um replace bem-sucedido ele já não existe.
"""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

PERMISSAO_PUBLICADA = 0o644


def escrever_atomico(conteudo: bytes, destino: Path) -> None:
    destino.parent.mkdir(parents=True, exist_ok=True)
    descritor, nome = tempfile.mkstemp(
        dir=destino.parent, prefix=f".{destino.name}.", suffix=".tmp"
    )
    temporario = Path(nome)
    try:
        with os.fdopen(descritor, "wb") as arquivo:
            arquivo.write(conteudo)
            arquivo.flush()
            os.fsync(arquivo.fileno())
        os.chmod(temporario, PERMISSAO_PUBLICADA)
        os.replace(temporario, destino)
    finally:
        if temporario.exists():
            temporario.unlink()
