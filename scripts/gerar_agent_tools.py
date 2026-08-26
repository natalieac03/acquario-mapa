#!/usr/bin/env python3
"""Gera o contrato do agente a partir do template, resolvendo os placeholders.

Arquivo próprio, e não um heredoc dentro do aplicador, para o mesmo motivo
que levou o lado do backend a virar script: o contrato é gerado de dois
lugares — `scripts/aplicar_campanha.sh` (monorepo) e
`backend/scripts/aplicar_campanha.py` (backend sozinho) — e duas cópias do
mesmo `replace` divergem em silêncio.

    python3 scripts/gerar_agent_tools.py TEMPLATE DESTINO NOME ELA DELA NELA ESTADO_NOME CAPITAL
"""

from __future__ import annotations

import json
import sys
from pathlib import Path


def gerar(template: Path, destino: Path, nome: str, ela: str, dela: str, nela: str, estado_nome: str, capital: str) -> None:
    texto = template.read_text(encoding="utf-8")
    texto = (
        texto.replace("{{NOME_COMPLETO}}", nome)
        .replace("{{ELA}}", ela)
        .replace("{{DELA}}", dela)
        .replace("{{NELA}}", nela)
        .replace("{{ESTADO_NOME}}", estado_nome)
        .replace("{{CAPITAL}}", capital)
    )
    if "{{" in texto:
        raise SystemExit(f"erro: placeholder não resolvido ao gerar {destino}.")
    # Falha cedo se a substituição quebrou o JSON — melhor aqui que no
    # runtime do agente, onde o sintoma vira "contrato não encontrado".
    json.loads(texto)
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(texto, encoding="utf-8")


def main() -> int:
    if len(sys.argv) != 9:
        raise SystemExit(__doc__.strip().splitlines()[-1].strip())
    template, destino, nome, ela, dela, nela, estado_nome, capital = sys.argv[1:9]
    gerar(Path(template), Path(destino), nome, ela, dela, nela, estado_nome, capital)
    return 0


if __name__ == "__main__":
    sys.exit(main())
