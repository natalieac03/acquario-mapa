"""Contrato da candidatura no lado do backend.

1. `app/candidata.py` concorda com o `campanha.conf`: divergência quer dizer gerado editado
   à mão ou conf não aplicado, e a API responderia com outra candidatura sem erro na tela.
2. As FLEXÕES de gênero do backend batem com as do frontend. Separar as árvores põe a
   tabela de flexão em dois lugares e duas linguagens; sem esta verificação, o dia em que
   uma for corrigida e a outra não, o painel escreve "eleito" e o agente "eleita".
Sem o frontend no disco (backend como repositório separado), o item 2 se declara pulado
dizendo o que não pôde conferir, em vez de passar em silêncio.
"""

from __future__ import annotations

import re
import shlex
from pathlib import Path

import pytest

from app import candidata

BACKEND = Path(__file__).resolve().parent.parent
RAIZ = BACKEND.parent

FLEXOES_ESPERADAS = {
    "F": {"ELA": "ela", "DELA": "dela", "NELA": "nela"},
    "M": {"ELA": "ele", "DELA": "dele", "NELA": "nele"},
}


def achar_conf() -> Path | None:
    for caminho in (BACKEND / "campanha.conf", RAIZ / "campanha.conf"):
        if caminho.is_file():
            return caminho
    return None


def ler_conf(caminho: Path) -> dict[str, str]:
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


def test_candidata_py_concorda_com_o_conf() -> None:
    caminho = achar_conf()
    if caminho is None:
        pytest.skip("campanha.conf não encontrado nesta árvore")
    conf = ler_conf(caminho)

    assert conf["CANDIDATA_NOME_COMPLETO"] == candidata.NOME_COMPLETO
    assert conf["CANDIDATA_MARCA"] == candidata.MARCA
    assert conf["CANDIDATA_PARTIDO"] == candidata.PARTIDO
    assert conf["CANDIDATA_GENERO"] == candidata.GENERO
    esperado_tratamento = (
        conf.get("CANDIDATA_NOME_TRATAMENTO") or conf["CANDIDATA_NOME_COMPLETO"]
    )
    assert esperado_tratamento == candidata.NOME_TRATAMENTO


def test_flexoes_correspondem_ao_genero_configurado() -> None:
    esperadas = FLEXOES_ESPERADAS[candidata.GENERO]
    assert esperadas["ELA"] == candidata.ELA
    assert esperadas["DELA"] == candidata.DELA
    assert esperadas["NELA"] == candidata.NELA


def test_flexoes_batem_com_as_do_frontend() -> None:
    gerado_ts = RAIZ / "src" / "config" / "candidata.ts"
    if not gerado_ts.is_file():
        pytest.skip(
            "src/config/candidata.ts não está nesta árvore (backend separado): "
            "não há como comparar as flexões dos dois lados aqui"
        )

    texto = gerado_ts.read_text(encoding="utf-8")

    def campo(nome: str) -> str:
        casada = re.search(rf'{nome}:\s*"([^"]*)"', texto)
        assert casada is not None, f"campo {nome} não encontrado em candidata.ts"
        return casada.group(1)

    assert campo("genero") == candidata.GENERO
    assert campo("nomeCompleto") == candidata.NOME_COMPLETO
    assert campo("ela") == candidata.ELA
    assert campo("dela") == candidata.DELA
    assert campo("nela") == candidata.NELA


def test_contrato_do_agente_nao_tem_placeholder() -> None:
    contrato = BACKEND / "data" / "agent-tools.json"
    if not contrato.is_file():
        pytest.skip("backend/data/agent-tools.json ainda não foi gerado")
    texto = contrato.read_text(encoding="utf-8")
    assert "{{" not in texto
    assert candidata.NOME_COMPLETO in texto
