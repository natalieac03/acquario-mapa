"""O mínimo de Python é 3.11 e todo lugar que o declara diz o mesmo.

pyproject.toml (requires-python e a versão do pacote, igual a app.__version__), o README e
o gerar_dados.sh, que recusa rodar com Python abaixo de 3.11. Os scripts usam
datetime.UTC, que só existe a partir do 3.11.
"""

from __future__ import annotations

import re
import tomllib
from pathlib import Path

from app import __version__

RAIZ = Path(__file__).resolve().parents[2]


def test_pyproject_declara_minimo_3_11_e_a_versao_do_app():
    projeto = tomllib.loads((RAIZ / "backend" / "pyproject.toml").read_text(encoding="utf-8"))
    assert projeto["project"]["requires-python"] == ">=3.11"
    assert projeto["project"]["version"] == __version__
    assert projeto["tool"]["ruff"]["target-version"] == "py311"


def test_readme_declara_python_3_11_ou_mais():
    assert re.search(r"Python 3\.11\+", (RAIZ / "README.md").read_text(encoding="utf-8"))


def test_gerar_dados_recusa_python_abaixo_de_3_11():
    script = (RAIZ / "gerar_dados.sh").read_text(encoding="utf-8")
    assert "sys.version_info >= (3, 11)" in script
    assert re.search(r"Python 3\.11\+ não encontrado", script)
    assert "exit 1" in script
