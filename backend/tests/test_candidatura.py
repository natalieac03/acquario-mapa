"""Contrato da candidatura no lado do backend.

Duas coisas sob teste, e a segunda é a que justifica o arquivo.

1. `app/candidata.py` concorda com o `campanha.conf`. Uma divergência aqui
   quer dizer que alguém editou o gerado à mão ou editou o conf e esqueceu de
   aplicar — e nos dois casos a API responde com uma candidatura e o conf
   descreve outra, sem erro nenhum na tela.

2. As FLEXÕES de gênero do backend batem com as do frontend. Separar as
   árvores tem um preço: a tabela de flexão passa a existir em dois lugares,
   em duas linguagens. O preço é aceitável enquanto alguém verifica que as
   duas dizem a mesma coisa; sem essa verificação, o dia em que uma for
   corrigida e a outra não, o painel escreve "eleito" e o agente responde
   "eleita" sobre a mesma pessoa.

Quando o frontend não está no disco — backend como repositório separado — o
item 2 não tem com o que comparar. O teste então diz o que não pôde conferir,
em vez de passar em silêncio dando a impressão de que conferiu.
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

    assert candidata.NOME_COMPLETO == conf["CANDIDATA_NOME_COMPLETO"]
    assert candidata.MARCA == conf["CANDIDATA_MARCA"]
    assert candidata.PARTIDO == conf["CANDIDATA_PARTIDO"]
    assert candidata.GENERO == conf["CANDIDATA_GENERO"]
    esperado_tratamento = (
        conf.get("CANDIDATA_NOME_TRATAMENTO") or conf["CANDIDATA_NOME_COMPLETO"]
    )
    assert candidata.NOME_TRATAMENTO == esperado_tratamento


def test_flexoes_correspondem_ao_genero_configurado() -> None:
    esperadas = FLEXOES_ESPERADAS[candidata.GENERO]
    assert candidata.ELA == esperadas["ELA"]
    assert candidata.DELA == esperadas["DELA"]
    assert candidata.NELA == esperadas["NELA"]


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
