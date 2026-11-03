#!/usr/bin/env python3
"""Confere se o snapshot da trajetória pertence à candidatura do conf.

Chamado pelo aplicador ANTES de qualquer artefato ser escrito: um
CANDIDATA_SNAPSHOT esquecido apontando para a candidatura anterior poria o nome
novo em cima dos VOTOS da pessoa antiga, sem erro em lugar nenhum. O resumo
impresso para conferência humana é a última linha de defesa, não a única.

Critérios, do mais forte para o mais fraco: SQ_CANDIDATO, quando configurado,
precisa aparecer no snapshot; o nome TSE normalizado (sem acento, caixa alta)
precisa casar com o nome completo de algum pleito; o partido TSE, quando
configurado, precisa casar em ao menos um pleito; e, se o snapshot declara
estado, ele precisa ser o do conf sendo aplicado (UF_ESPERADA, passada pelo aplicador;
sem ela, o de scripts/estado.py). Na troca de estado o estado.py ainda é o anterior.

    valida_snapshot.py SNAPSHOT CONF_NOME_TSE CONF_PARTIDO CONF_SQ [UF_ESPERADA]
"""

from __future__ import annotations

import json
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import estado  # noqa: E402


def normalizar(texto: str) -> str:
    sem_acento = unicodedata.normalize("NFD", texto)
    sem_acento = "".join(c for c in sem_acento if not unicodedata.combining(c))
    return " ".join(sem_acento.upper().split())


def main() -> int:
    caminho, nome_tse, partido_tse, sq = sys.argv[1:5]
    uf_esperada = sys.argv[5] if len(sys.argv) > 5 and sys.argv[5] else estado.UF
    dados = json.loads(Path(caminho).read_text(encoding="utf-8"))
    contests = dados.get("contests") or []
    if not contests:
        print("erro: o snapshot não tem nenhum pleito.", file=sys.stderr)
        return 1

    problemas: list[str] = []

    uf_snapshot = (dados.get("metadata") or {}).get("state")
    if uf_snapshot and uf_snapshot != uf_esperada:
        problemas.append(
            f"UF do snapshot é {uf_snapshot!r}; esta instalação é {uf_esperada} "
            "(campanha.conf)."
        )

    nomes = {normalizar(c["candidatura"]["nomeCompleto"]) for c in contests}
    urnas = {normalizar(c["candidatura"].get("nomeUrna") or "") for c in contests}
    if nome_tse:
        alvo = normalizar(nome_tse)
        if alvo not in nomes and alvo not in urnas:
            problemas.append(
                f"CANDIDATA_NOME_TSE={nome_tse!r} não casa com nenhum pleito do "
                f"snapshot (nomes lá: {sorted(nomes)})."
            )

    if partido_tse:
        partidos = {c["candidatura"].get("partido") for c in contests}
        if partido_tse not in partidos:
            problemas.append(
                f"CANDIDATA_PARTIDO_TSE={partido_tse!r} não aparece no snapshot "
                f"(partidos lá: {sorted(p for p in partidos if p)})."
            )

    if sq:
        sqs_conf = set(sq.split())
        sqs_snapshot = {str(c["candidatura"].get("sqCandidato")) for c in contests}
        if not sqs_conf & sqs_snapshot:
            problemas.append(
                f"Nenhum SQ_CANDIDATO do conf ({sorted(sqs_conf)}) aparece no "
                f"snapshot ({sorted(sqs_snapshot)})."
            )

    if problemas:
        print(
            "erro: o snapshot NÃO pertence à candidatura do campanha.conf — "
            "nenhum artefato foi escrito.",
            file=sys.stderr,
        )
        for problema in problemas:
            print(f"  - {problema}", file=sys.stderr)
        print(
            "  Corrija CANDIDATA_SNAPSHOT (ou os campos *_TSE) e rode de novo. "
            "Mostrar o nome novo sobre os votos da pessoa anterior é o pior "
            "defeito possível desta instalação, e é silencioso.",
            file=sys.stderr,
        )
        return 1

    print(f"snapshot validado contra o conf ({len(contests)} pleitos).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
