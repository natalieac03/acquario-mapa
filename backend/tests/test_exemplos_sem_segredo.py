"""Nenhum arquivo *.example do repositório carrega chave ou segredo real.

Os exemplos são copiados à mão para .env e publicados junto com o código;
uma chave colada ali vaza para quem clonar. Placeholder sempre.
Segredo que passaria na validação de produção é segredo de verdade.
Fica fora da varredura o que não se publica; cada pasta em PASTAS_FORA traz o motivo.
EXEMPLOS_RAIZ aponta outra árvore para conferir. As chaves do
teste do detector são montadas em pedaços para este arquivo não casar com o próprio grep.
"""

from __future__ import annotations

import os
import re
from pathlib import Path

import pytest

from app.config import segredo_fraco

RAIZ = Path(os.environ.get("EXEMPLOS_RAIZ") or Path(__file__).resolve().parents[2])
PASTAS_FORA: list[dict[str, str]] = [
    {"arquivo": "node_modules", "motivo": "Dependências do npm: não são exemplos do projeto."},
    {"arquivo": ".git", "motivo": "Objetos do git, não arquivos publicados."},
    {"arquivo": ".venv", "motivo": "Ambiente virtual do Python: dependências de terceiros."},
    {"arquivo": "dist", "motivo": "Build do frontend, gerado a cada npm run build."},
    {"arquivo": ".backups", "motivo": "Cópias locais fora do git (gitignored), nunca publicadas."},
    {"arquivo": "__pycache__", "motivo": "Bytecode gerado pelo Python."},
]
IGNORADAS = {item["arquivo"] for item in PASTAS_FORA}

PADROES_DE_CHAVE = {
    "Google API": re.compile(r"AIza[0-9A-Za-z_-]{30,}"),
    "OpenRouter": re.compile(r"sk-or-v1-[0-9a-f]{20,}"),
    "chave sk-": re.compile(r"sk-[A-Za-z0-9]{20,}"),
}
SEGREDOS = ("SESSION_SECRET", "REGISTRATION_HMAC_KEY")


def arquivos_de_exemplo(raiz: Path) -> list[Path]:
    encontrados = []
    for pasta, subpastas, nomes in os.walk(raiz):
        subpastas[:] = [nome for nome in subpastas if nome not in IGNORADAS]
        encontrados += [Path(pasta) / nome for nome in nomes if nome.endswith(".example")]
    return sorted(encontrados)


def problemas(texto: str) -> list[str]:
    achados = [nome for nome, padrao in PADROES_DE_CHAVE.items() if padrao.search(texto)]
    for linha in texto.splitlines():
        chave, _, valor = linha.partition("=")
        valor = valor.strip().strip("\"'")
        if chave.strip() in SEGREDOS and valor and not segredo_fraco(valor):
            achados.append(chave.strip())
    return achados


def test_toda_pasta_fora_da_varredura_tem_motivo() -> None:
    assert [item["arquivo"] for item in PASTAS_FORA if not item["motivo"].strip()] == []


def test_ha_exemplos_para_conferir() -> None:
    assert arquivos_de_exemplo(RAIZ), f"nenhum *.example em {RAIZ}"


@pytest.mark.parametrize(
    "arquivo", arquivos_de_exemplo(RAIZ), ids=lambda p: str(p.relative_to(RAIZ))
)
def test_exemplo_sem_chave_real(arquivo: Path) -> None:
    assert problemas(arquivo.read_text(encoding="utf-8")) == []


def test_o_detector_reconhece_chave_e_segredo() -> None:
    google = "AIza" + "Sy" + "B" * 33
    openrouter = "sk-or-v1-" + "a1" * 32
    assert problemas(f"VITE_GOOGLE_MAPS_API_KEY={google}") == ["Google API"]
    assert "OpenRouter" in problemas(f"OPENROUTER_API_KEY={openrouter}")
    assert problemas("SESSION_SECRET=" + "9f" * 32) == ["SESSION_SECRET"]
    assert problemas("REGISTRATION_HMAC_KEY=gere_uma_chave_com_openssl_rand_hex_32") == []
    assert problemas("SESSION_SECRET=") == []
