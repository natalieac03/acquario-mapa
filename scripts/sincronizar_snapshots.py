#!/usr/bin/env python3
"""Espelha em backend/data/ os snapshots que o serviço da API precisa.

No Railway o serviço `api` tem Root Directory `backend/`: nada fora dessa pasta
entra na imagem, nem src/data/ nem shared/. Por isso a carga do banco
(`python -m app.cli ... --file data/...`) e o agente leem cópias em
backend/data/. Este script é a ÚNICA forma de atualizar essas cópias:

* copia os arquivos listados em SNAPSHOTS (de src/data/) e COMPARTILHADOS (de
  shared/) para backend/data/;
* recusa sobrescrever uma cópia com dado por um placeholder "pendente" (foi
  assim que a cópia boa do party-votes.json quase se perdeu: src/data tinha o
  placeholder e o cp cego o espalharia por cima);
* grava backend/data/manifest.json com o SHA-256 de cada arquivo, e um teste
  do frontend confere que origem, cópia e manifesto batem.

Uso, na raiz do projeto:

    python3 scripts/sincronizar_snapshots.py            # copia e grava o manifesto
    python3 scripts/sincronizar_snapshots.py --conferir # só confere; sai 1 se divergir
"""

# SNAPSHOTS: os de src/data usados pela carga do banco no serviço da API.
# COMPARTILHADOS: o contrato do agente, lido pelo backend quando shared/ não
# existe na imagem.

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from arquivos import escrever_atomico  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
DESTINO = RAIZ / "backend" / "data"
MANIFESTO = DESTINO / "manifest.json"

SNAPSHOTS = (
    "electorate.json",
    "socioeconomic.json",
    "election-history.json",
    "party-spectrum.json",
    "party-votes.json",
)
COMPARTILHADOS = (
    "agent-tools.json",
    "agent-tools.template.json",
)


def origens() -> list[Path]:
    return [RAIZ / "src" / "data" / nome for nome in SNAPSHOTS] + [
        RAIZ / "shared" / nome for nome in COMPARTILHADOS
    ]


def sha256(caminho: Path) -> str:
    return hashlib.sha256(caminho.read_bytes()).hexdigest()


def pendente(caminho: Path) -> bool:
    try:
        dados = json.loads(caminho.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return False
    metadados = dados.get("metadata") if isinstance(dados, dict) else None
    return isinstance(metadados, dict) and metadados.get("status") == "pendente"


def manifesto_esperado() -> dict[str, object]:
    return {
        "_leiame": (
            "Gerado por scripts/sincronizar_snapshots.py. Não edite: rode o script. "
            "SHA-256 de cada cópia em backend/data e o arquivo de origem."
        ),
        "arquivos": {
            origem.name: {
                "origem": origem.relative_to(RAIZ).as_posix(),
                "sha256": sha256(origem),
            }
            for origem in origens()
        },
    }


def serializar(manifesto: dict[str, object]) -> bytes:
    return (json.dumps(manifesto, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def conferir() -> int:
    problemas: list[str] = []
    for origem in origens():
        copia = DESTINO / origem.name
        if not origem.is_file():
            problemas.append(f"origem ausente: {origem.relative_to(RAIZ)}")
        elif not copia.is_file():
            problemas.append(f"cópia ausente: {copia.relative_to(RAIZ)}")
        elif sha256(origem) != sha256(copia):
            problemas.append(f"{origem.name}: cópia em backend/data difere da origem")
    if not problemas:
        atual = MANIFESTO.read_bytes() if MANIFESTO.is_file() else b""
        if atual != serializar(manifesto_esperado()):
            problemas.append("backend/data/manifest.json desatualizado")
    if problemas:
        print("Snapshots fora de sincronia (rode sem --conferir):")
        for problema in problemas:
            print(f"  - {problema}")
        return 1
    print("backend/data em sincronia com src/data e shared/.")
    return 0


def sincronizar() -> int:
    recusados: list[str] = []
    for origem in origens():
        copia = DESTINO / origem.name
        if not origem.is_file():
            raise SystemExit(f"Origem ausente: {origem.relative_to(RAIZ)}")
        if pendente(origem) and copia.is_file() and not pendente(copia):
            recusados.append(origem.name)
    if recusados:
        raise SystemExit(
            "Recusado: a origem está 'pendente' e a cópia em backend/data tem dado: "
            + ", ".join(recusados)
            + ". Gere o dado (bash gerar_dados.sh) ou traga a cópia boa para src/data."
        )
    for origem in origens():
        escrever_atomico(origem.read_bytes(), DESTINO / origem.name)
        print(f"  copiado: {origem.relative_to(RAIZ)} -> backend/data/{origem.name}")
    escrever_atomico(serializar(manifesto_esperado()), MANIFESTO)
    print("  manifesto: backend/data/manifest.json")
    return 0


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--conferir",
        action="store_true",
        help="Não copia nada: só confere origem, cópia e manifesto (sai 1 se divergir).",
    )
    args = parser.parse_args()
    sys.exit(conferir() if args.conferir else sincronizar())


if __name__ == "__main__":
    main()
