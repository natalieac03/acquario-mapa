"""Relatório de tamanho e complexidade das funções (frontend e backend/scripts).

Uso: python3 scripts/dev/relatorio_tamanho.py [saida.md]   (padrão:
scripts/dev/relatorio_tamanho.md, fora do git). Com --json imprime só os
totais, para a tabela antes/depois.

Frontend: roda o oxlint com limites 1 numa configuração temporária, o que faz
cada função relatar as próprias linhas (sem brancos e comentários) e a
complexidade. Backend e scripts: linhas pelo ast (fim - início + 1) e
complexidade pelo C901 do ruff com limite 1. Mesmas réguas do Bloco 1:
60/150 linhas, complexidade 15 (TS) e 12 (Python).
"""

from __future__ import annotations

import ast
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
RUFF = RAIZ / "backend" / ".venv" / "bin" / "ruff"
PASTAS_PY = [RAIZ / "backend" / "app", RAIZ / "scripts"]
FORA_PY = ("scripts/tests/", "scripts/dev/")


def medir_ts() -> list[dict]:
    config = {
        "plugins": ["typescript", "react"],
        "rules": {
            "eslint/max-lines-per-function": [
                "warn",
                {"max": 1, "skipBlankLines": True, "skipComments": True},
            ],
            "eslint/complexity": ["warn", {"max": 0}],
        },
    }
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as arquivo:
        json.dump(config, arquivo)
    saida = subprocess.run(
        ["npx", "oxlint", "-c", arquivo.name, "-f", "unix", "src"],
        cwd=RAIZ, capture_output=True, text=True, check=False,
    ).stdout
    Path(arquivo.name).unlink()
    funcoes: dict[tuple[str, str], dict] = {}
    padrao = re.compile(r"^(?P<arq>[^:]+):(?P<lin>\d+):\d+: (?P<msg>.*)$")
    for linha in saida.splitlines():
        achado = padrao.match(linha)
        if not achado:
            continue
        msg = achado["msg"]
        nome = re.search(r"function `([^`]*)`", msg)
        chave = (achado["arq"], achado["lin"])
        item = funcoes.setdefault(chave, {"arquivo": achado["arq"], "linha": int(achado["lin"]),
                                          "nome": nome[1] if nome else "(anônima)",
                                          "linhas": 0, "complexidade": 0})
        if nome and item["nome"] == "(anônima)":
            item["nome"] = nome[1]
        if (n := re.search(r"too many lines \((\d+)\)", msg)):
            item["linhas"] = int(n[1])
        if (n := re.search(r"complexity of (\d+)", msg)):
            item["complexidade"] = int(n[1])
    return list(funcoes.values())


def medir_py() -> list[dict]:
    complexidade: dict[tuple[str, int], int] = {}
    saida = subprocess.run(
        [str(RUFF), "check", "--isolated", "--select", "C901", "--config",
         "lint.mccabe.max-complexity=0", "--output-format", "concise", *map(str, PASTAS_PY)],
        cwd=RAIZ, capture_output=True, text=True, check=False,
    ).stdout
    for linha in saida.splitlines():
        if (m := re.match(r"^(.+?):(\d+):\d+: C901 `[^`]+` is too complex \((\d+) > 0\)", linha)):
            complexidade[(str(Path(m[1]).resolve()), int(m[2]))] = int(m[3])
    funcoes = []
    for pasta in PASTAS_PY:
        for caminho in pasta.rglob("*.py"):
            relativo = caminho.relative_to(RAIZ).as_posix()
            if relativo.startswith(FORA_PY) or "/.venv/" in relativo:
                continue
            arvore = ast.parse(caminho.read_text(encoding="utf-8"))
            for no in ast.walk(arvore):
                if isinstance(no, ast.FunctionDef | ast.AsyncFunctionDef):
                    funcoes.append({
                        "arquivo": relativo, "linha": no.lineno, "nome": no.name,
                        "linhas": no.end_lineno - no.lineno + 1,
                        "complexidade": complexidade.get((str(caminho.resolve()), no.lineno), 1),
                    })
    return funcoes


def linhas_de_codigo(extensoes: tuple[str, ...], pastas: list[Path]) -> tuple[int, str, int]:
    total, maior, maior_n = 0, "", 0
    for pasta in pastas:
        for caminho in pasta.rglob("*"):
            relativo = caminho.relative_to(RAIZ).as_posix()
            fora = "/.venv/" in relativo or relativo.startswith(FORA_PY)
            if caminho.suffix not in extensoes or fora:
                continue
            if "/data/" in relativo or caminho.name == "index.css":
                continue
            n = len(caminho.read_text(encoding="utf-8").splitlines())
            total += n
            if n > maior_n:
                maior, maior_n = relativo, n
    return total, maior, maior_n


def resumo(funcoes: list[dict], limite_linhas: int, limite_cx: int) -> dict:
    maior = max(funcoes, key=lambda f: f["linhas"])
    return {
        "funcoes": len(funcoes),
        "maior_funcao": f"{maior['nome']} ({maior['arquivo']}, {maior['linhas']} linhas)",
        "acima_de_60_linhas": sum(f["linhas"] > 60 for f in funcoes),
        f"acima_de_{limite_linhas}_linhas": sum(f["linhas"] > limite_linhas for f in funcoes),
        f"complexidade_acima_de_{limite_cx}": sum(f["complexidade"] > limite_cx for f in funcoes),
    }


def tabela(funcoes: list[dict]) -> str:
    piores = sorted(funcoes, key=lambda f: (f["linhas"], f["complexidade"]), reverse=True)[:30]
    linhas = ["| # | função | arquivo:linha | linhas | complexidade |", "|---|---|---|---|---|"]
    for i, f in enumerate(piores, 1):
        linhas.append(
            f"| {i} | `{f['nome']}` | {f['arquivo']}:{f['linha']} "
            f"| {f['linhas']} | {f['complexidade']} |"
        )
    return "\n".join(linhas)


def main() -> None:
    ts, py = medir_ts(), medir_py()
    totais = {
        "frontend": {
            **resumo(ts, 60, 15),
            "linhas_src": linhas_de_codigo((".ts", ".tsx"), [RAIZ / "src"]),
        },
        "python": {**resumo(py, 50, 12),
                   "linhas": linhas_de_codigo((".py",), PASTAS_PY)},
    }
    if "--json" in sys.argv:
        print(json.dumps(totais, ensure_ascii=False, indent=1))
        return
    destino = Path(next((a for a in sys.argv[1:] if not a.startswith("--")),
                        RAIZ / "scripts" / "dev" / "relatorio_tamanho.md"))
    destino.write_text(
        "# Relatório de tamanho e complexidade\n\n"
        f"```json\n{json.dumps(totais, ensure_ascii=False, indent=1)}\n```\n\n"
        "## Frontend (src/): 30 piores funções\n\n" + tabela(ts) + "\n\n"
        "## Backend e scripts: 30 piores funções\n\n" + tabela(py) + "\n",
        encoding="utf-8",
    )
    print(f"Relatório em {destino.relative_to(RAIZ)}")


if __name__ == "__main__":
    main()
