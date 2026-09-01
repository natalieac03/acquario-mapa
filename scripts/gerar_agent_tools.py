#!/usr/bin/env python3
"""Gera o contrato do agente a partir do template, resolvendo os placeholders.

Arquivo próprio, e não um heredoc dentro do aplicador, para o mesmo motivo
que levou o lado do backend a virar script: o contrato é gerado de TRÊS
lugares — `scripts/aplicar_campanha.sh` (monorepo),
`backend/scripts/aplicar_campanha.py` (backend sozinho) e
`scripts/aplicar_campanha.py` (o que o `aplicar_campanha.sh` da raiz chama) —
e cópias do mesmo `replace` divergem em silêncio.

    python3 scripts/gerar_agent_tools.py TEMPLATE DESTINO NOME ELA DELA NELA ESTADO_NOME CAPITAL
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

#: Marcas de instalações conhecidas que NÃO podem sobreviver no template.
#: Se uma delas aparece no texto resolvido, o template tem nome de campanha
#: escrito à mão onde deveria haver placeholder — e era exatamente assim que o
#: contrato apodrecia sem ninguém notar. Espelha MARCAS_CONHECIDAS de
#: scripts/aplicar_campanha.py, mas serve ao propósito oposto: lá é para
#: trocar, aqui é para PROIBIR.
MARCAS_PROIBIDAS = (
    r"\bDra\. Adriana Accorsi\b",
    r"\bAdriana Accorsi\b",
    r"\bACCORSI\b",
    r"\bProfessor Edward Madureira\b",
    r"\bEdward Madureira\b",
    r"\bEDWARD\b",
    r"\bPaulo Pimenta\b",
    r"\bPIMENTA\b",
)


def resolver(
    template: str,
    *,
    nome: str,
    ela: str,
    dela: str,
    nela: str,
    estado_nome: str,
    capital: str,
) -> str:
    """Template -> contrato concreto. Pura: não lê nem escreve arquivo.

    Ser pura é o que permite ao `--conferir` comparar o contrato ESPERADO com
    o que está em disco. Enquanto a geração só sabia escrever, o verificador
    não tinha contra o que comparar e dizia "tudo em dia" sobre um arquivo
    podre.
    """
    # A checagem de marca roda ANTES da substituição, no template cru: depois
    # dela, "Paulo Pimenta" vindo de {{NOME_COMPLETO}} e "Paulo Pimenta"
    # escrito à mão são o mesmo texto, e é justamente o segundo que precisa
    # ser pego — ele passaria despercebido nesta instalação e vazaria para a
    # próxima. Marca no template é rot, sempre.
    for padrao in MARCAS_PROIBIDAS:
        achado = re.search(padrao, template)
        if achado:
            raise SystemExit(
                f'erro: o template do agente tem a marca "{achado.group(0)}" '
                "escrita à mão. Troque por {{NOME_COMPLETO}} (ou o placeholder "
                "correspondente): o template precisa valer para qualquer "
                "instalação."
            )
    texto = (
        template.replace("{{NOME_COMPLETO}}", nome)
        .replace("{{ELA}}", ela)
        .replace("{{DELA}}", dela)
        .replace("{{NELA}}", nela)
        .replace("{{ESTADO_NOME}}", estado_nome)
        .replace("{{CAPITAL}}", capital)
    )
    if "{{" in texto:
        sobrou = sorted(set(re.findall(r"\{\{[^}]*\}\}", texto)))
        raise SystemExit(
            "erro: placeholder não resolvido no template do agente: "
            f"{', '.join(sobrou)}."
        )
    # Falha cedo se a substituição quebrou o JSON — melhor aqui que no
    # runtime do agente, onde o sintoma vira "contrato não encontrado".
    json.loads(texto)
    # Uma linha final, sempre: os três geradores precisam produzir o MESMO
    # byte a byte, senão o --conferir acusa divergência a cada troca de
    # caminho e o teste de espelho shared/ <-> backend/data/ reprova.
    return texto.rstrip("\n") + "\n"


def gerar(
    template: Path,
    destino: Path,
    nome: str,
    ela: str,
    dela: str,
    nela: str,
    estado_nome: str,
    capital: str,
) -> None:
    texto = resolver(
        template.read_text(encoding="utf-8"),
        nome=nome,
        ela=ela,
        dela=dela,
        nela=nela,
        estado_nome=estado_nome,
        capital=capital,
    )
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
