"""O campanha.conf é a única fonte: nada gerado a partir dele foi editado à mão.

Roda o aplicador em modo --conferir (não escreve nada) e o gerador da base
sintética de cadastros numa pasta temporária. Só faz sentido no monorepo:
num repositório só do backend, os testes se declaram pulados.
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parents[2]
APLICADOR = RAIZ / "scripts" / "aplicar_campanha.py"
GERADOR_DEMO = RAIZ / "scripts" / "generate_registration_demo.py"

pytestmark = pytest.mark.skipif(
    not APLICADOR.is_file(), reason="fora do monorepo: scripts/ não está presente"
)


def rodar(*argumentos: str | Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, *map(str, argumentos)],
        cwd=RAIZ,
        capture_output=True,
        text=True,
        check=False,
    )


def test_arquivos_gerados_concordam_com_o_campanha_conf() -> None:
    resultado = rodar(APLICADOR, "--conferir")
    assert resultado.returncode == 0, resultado.stdout + resultado.stderr


def test_gerador_da_base_sintetica_reproduz_o_arquivo_versionado(tmp_path: Path) -> None:
    saida = tmp_path / "demo.json"
    resultado = rodar(GERADOR_DEMO, "--saida", saida)
    assert resultado.returncode == 0, resultado.stderr
    versionado = RAIZ / "src" / "data" / "campaign-registrations-demo.json"
    assert saida.read_bytes() == versionado.read_bytes()


def test_gerador_da_base_sintetica_passa_no_autoteste() -> None:
    resultado = rodar(GERADOR_DEMO, "--selftest")
    assert resultado.returncode == 0, resultado.stdout
