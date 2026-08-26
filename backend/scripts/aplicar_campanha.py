#!/usr/bin/env python3
"""Aplica o campanha.conf no lado BACKEND, sem depender da árvore do frontend.

Existe para o backend poder viver sozinho — repositório separado, imagem
separada, deploy separado. O aplicador da raiz (`scripts/aplicar_campanha.sh`)
escreve nas duas árvores quando as duas estão presentes; este aqui escreve só
na de cá, lendo o mesmo arquivo de configuração.

Gera dois artefatos:

  1. app/candidata.py ....... identidade e flexões para a API e o prompt
  2. data/agent-tools.json .. contrato do agente, a partir do template

Procura o conf, nesta ordem:
  - o caminho passado em --conf;
  - backend/campanha.conf (cópia local, quando o backend é repositório à parte);
  - ../campanha.conf (monorepo, o arquivo da raiz).

E o template do agente em --template, data/agent-tools.template.json ou
../shared/agent-tools.template.json.

    python3 scripts/aplicar_campanha.py

IMPORTANTE — as flexões daqui e as de `src/config/candidata.ts` precisam ser
as MESMAS. Elas estão escritas duas vezes, uma em cada linguagem, e é esse o
preço de separar as árvores. O teste `tests/test_candidatura.py` compara os
dois lados quando ambos estão no disco; num repositório só do backend, ele
verifica o que dá para verificar de cá e diz o que não pôde conferir.
"""

from __future__ import annotations

import argparse
import json
import shlex
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
RAIZ_MONOREPO = BACKEND.parent

OBRIGATORIOS = (
    "CANDIDATA_NOME_COMPLETO",
    "CANDIDATA_MARCA",
    "CANDIDATA_PARTIDO",
    "CANDIDATA_GENERO",
)

# Mesma tabela do `aplicar_campanha.sh`. Duplicada de propósito, e comentada
# nos dois lados: quem mexer numa precisa mexer na outra.
FLEXOES = {
    "F": {"ela": "ela", "dela": "dela", "nela": "nela"},
    "M": {"ela": "ele", "dela": "dele", "nela": "nele"},
}


def ler_conf(caminho: Path) -> dict[str, str]:
    """Lê o conf como shell simples (KEY="valor"), sem executá-lo.

    `source` num script de shell é conveniente; aqui seria uma porta aberta —
    o conf viraria código executado pelo processo que sobe a API. `shlex`
    entende as aspas e não executa nada.
    """
    valores: dict[str, str] = {}
    for linha in caminho.read_text(encoding="utf-8").splitlines():
        linha = linha.strip()
        if not linha or linha.startswith("#") or "=" not in linha:
            continue
        chave, _, bruto = linha.partition("=")
        chave = chave.strip()
        if not chave.isupper():
            continue
        partes = shlex.split(bruto, comments=True)
        valores[chave] = partes[0] if partes else ""
    return valores


def achar(candidatos: list[Path | None], oque: str) -> Path:
    for caminho in candidatos:
        if caminho and caminho.is_file():
            return caminho
    procurados = ", ".join(str(c) for c in candidatos if c)
    raise SystemExit(f"erro: {oque} não encontrado. Procurei em: {procurados}")


def gerar_candidata_py(conf: dict[str, str], destino: Path) -> None:
    genero = conf["CANDIDATA_GENERO"]
    flex = FLEXOES[genero]
    tratamento = conf.get("CANDIDATA_NOME_TRATAMENTO") or conf["CANDIDATA_NOME_COMPLETO"]

    def literal(valor: str) -> str:
        """Aspas duplas sempre, para a saída ser byte a byte previsível."""
        return json.dumps(valor, ensure_ascii=False)

    destino.write_text(
        f'''"""ARQUIVO GERADO por scripts/aplicar_campanha.py a partir do campanha.conf.

NAO EDITE A MAO: a proxima aplicacao sobrescreve. Espelha
src/config/candidata.ts para o runtime Python — a API e o prompt do agente
leem daqui, porque no deploy o backend sobe sem acesso a src/.
"""

from __future__ import annotations

from typing import Final

NOME_COMPLETO: Final[str] = {literal(conf["CANDIDATA_NOME_COMPLETO"])}
NOME_TRATAMENTO: Final[str] = {literal(tratamento)}
MARCA: Final[str] = {literal(conf["CANDIDATA_MARCA"])}
PARTIDO: Final[str] = {literal(conf["CANDIDATA_PARTIDO"])}
GENERO: Final[str] = {literal(genero)}

# Flexoes de genero para prosa gerada no backend (prompt do agente).
ELA: Final[str] = {literal(flex["ela"])}
DELA: Final[str] = {literal(flex["dela"])}
NELA: Final[str] = {literal(flex["nela"])}
''',
        encoding="utf-8",
    )


def gerar_agent_tools(conf: dict[str, str], template: Path, destino: Path) -> None:
    # Estado vem de app/estado.py — o mesmo arquivo que o resto do backend usa.
    sys.path.insert(0, str(BACKEND))
    from app import estado  # noqa: E402  (import tardio: só aqui é preciso)

    flex = FLEXOES[conf["CANDIDATA_GENERO"]]
    texto = template.read_text(encoding="utf-8")
    texto = (
        texto.replace("{{NOME_COMPLETO}}", conf["CANDIDATA_NOME_COMPLETO"])
        .replace("{{ELA}}", flex["ela"])
        .replace("{{DELA}}", flex["dela"])
        .replace("{{NELA}}", flex["nela"])
        .replace("{{ESTADO_NOME}}", estado.NOME)
        .replace("{{CAPITAL}}", estado.CAPITAL_NOME)
    )
    if "{{" in texto:
        raise SystemExit("erro: placeholder não resolvido no template do agente.")
    json.loads(texto)  # falha cedo se a substituição quebrou o JSON
    destino.write_text(texto, encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--conf", type=Path, default=None)
    parser.add_argument("--template", type=Path, default=None)
    args = parser.parse_args()

    caminho_conf = achar(
        [args.conf, BACKEND / "campanha.conf", RAIZ_MONOREPO / "campanha.conf"],
        "campanha.conf",
    )
    conf = ler_conf(caminho_conf)

    faltando = [chave for chave in OBRIGATORIOS if not conf.get(chave)]
    if faltando:
        raise SystemExit(f"erro: campos obrigatórios vazios: {', '.join(faltando)}")
    if conf["CANDIDATA_GENERO"] not in FLEXOES:
        raise SystemExit(
            f'erro: CANDIDATA_GENERO deve ser "F" ou "M" (veio "{conf["CANDIDATA_GENERO"]}").'
        )

    print(f"conf: {caminho_conf}")

    destino_py = BACKEND / "app" / "candidata.py"
    gerar_candidata_py(conf, destino_py)
    print(f"gerado: {destino_py.relative_to(BACKEND)}")

    caminho_template = achar(
        [
            args.template,
            BACKEND / "data" / "agent-tools.template.json",
            RAIZ_MONOREPO / "shared" / "agent-tools.template.json",
        ],
        "agent-tools.template.json",
    )
    destino_tools = BACKEND / "data" / "agent-tools.json"
    destino_tools.parent.mkdir(parents=True, exist_ok=True)
    gerar_agent_tools(conf, caminho_template, destino_tools)
    print(f"gerado: {destino_tools.relative_to(BACKEND)} (de {caminho_template.name})")

    print(
        f"\ncandidatura: {conf['CANDIDATA_NOME_COMPLETO']} "
        f"({conf['CANDIDATA_PARTIDO']}, gênero {conf['CANDIDATA_GENERO']})"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
