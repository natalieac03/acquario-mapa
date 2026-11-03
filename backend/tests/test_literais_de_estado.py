"""Fatos do estado e anos de eleição não aparecem como literal no Python da aplicação e do ETL.

Varre o código (números e strings; comentários e docstrings ficam de fora) de
scripts/*.py e backend/app/**/*.py atrás de três coisas: o número de municípios do
estado, a sigla da UF e anos de eleição (pares de 1994 a 2038). A fonte desses fatos é
estado.py, o campanha.conf e os metadados dos snapshots. O que precisa mesmo ser literal
está em EXCECOES, cada item com o motivo; motivo vazio reprova.
"""

from __future__ import annotations

import ast
import io
import re
import tokenize
from pathlib import Path

from app import estado

RAIZ = Path(__file__).resolve().parents[2]
ANO_DE_ELEICAO = re.compile(r"(?<!\d)(199[468]|20[0-3][02468])(?!\d)")

EXCECOES: list[dict[str, object]] = [
    {
        "arquivo": "scripts/estado.py",
        "literais": [str(estado.MUNICIPIOS), estado.UF],
        "motivo": "É a fonte: gerado por aplicar_campanha.py a partir do campanha.conf.",
    },
    {
        "arquivo": "backend/app/estado.py",
        "literais": [str(estado.MUNICIPIOS), estado.UF],
        "motivo": "É a fonte: gerado por aplicar_campanha.py a partir do campanha.conf.",
    },
    {
        "arquivo": "backend/app/cli/comum.py",
        "literais": ["2018", "2022", "2026"],
        "motivo": "Regra de antes, usada só quando o snapshot está pendente e não declara anos.",
    },
    {
        "arquivo": "backend/app/cli/municipios.py",
        "literais": ["2026"],
        "motivo": "Nome da importação (tse_electorate_2026): casa com a coluna electorate_2026 "
        "do modelo e com o histórico de ImportRun já gravado.",
    },
    {
        "arquivo": "backend/app/security.py",
        "literais": ["2026"],
        "motivo": "Faz parte da senha fictícia do hash de comparação em tempo constante; "
        "não é ano de eleição.",
    },
    {
        "arquivo": "backend/app/transferegov.py",
        "literais": ["2018"],
        "motivo": "Piso padrão da janela de emendas (decisão de produto); não é ano de eleição.",
    },
    {
        "arquivo": "backend/app/api/routes/transferegov.py",
        "literais": ["2000", "2010", "2018"],
        "motivo": "Limites de validação e descrição da janela de emendas no OpenAPI; "
        "não são anos de eleição.",
    },
    {
        "arquivo": "scripts/process_emendas_estaduais.py",
        "literais": ["GO"],
        "motivo": "Domínio do sistema de emendas do governo estadual (emendas.sistemas.go.gov.br), "
        "a fonte que este script lê.",
    },
    {
        "arquivo": "scripts/process_ibge.py",
        "literais": ["2010", "2022", "2024"],
        "motivo": "Ano de referência de cada indicador do IBGE (Censo e estimativas), "
        "não de eleição.",
    },
    {
        "arquivo": "scripts/process_ibge_age.py",
        "literais": ["2022"],
        "motivo": "Censo Demográfico 2022, a fonte da tabela 9514.",
    },
    {
        "arquivo": "scripts/process_ibge_literacy.py",
        "literais": ["2022"],
        "motivo": "Censo Demográfico 2022, a fonte da tabela 9542.",
    },
    {
        "arquivo": "scripts/ajustar_anos.py",
        "literais": ["2018", "2022"],
        "motivo": "Exemplo de uso no --help (--remover-anos 2018) e o Censo 2022 do status.",
    },
    {
        "arquivo": "scripts/generate_registration_demo.py",
        "literais": ["2026"],
        "motivo": "Data de referência fixa: a demonstração sintética sai igual a cada geração.",
    },
    {
        "arquivo": "scripts/process_tse_history.py",
        "literais": ["2018", "2022"],
        "motivo": "O processador é dos pleitos gerais de 2018 e 2022: os anos são os pacotes do "
        "TSE que ele lê (--section-2018 etc.); o snapshot gerado declara esses anos.",
    },
    {
        "arquivo": "scripts/process_tse_municipal.py",
        "literais": ["2020", "2024"],
        "motivo": "O processador é das municipais de 2020 e 2024: os anos são os pacotes do TSE "
        "que ele lê; o snapshot gerado declara esses anos.",
    },
    {
        "arquivo": "scripts/process_tse_sections.py",
        "literais": ["2018", "2020", "2022", "2024"],
        "motivo": "Tabela ano -> cargos dos pacotes de seção do TSE que o processador sabe ler, "
        "e o exemplo do --places-file no --help.",
    },
]


def _arquivos() -> list[Path]:
    return sorted(
        [*RAIZ.glob("scripts/*.py"), *RAIZ.glob("backend/app/**/*.py")],
        key=lambda caminho: caminho.as_posix(),
    )


def _linhas_de_docstring(texto: str) -> set[int]:
    linhas: set[int] = set()
    for no in ast.walk(ast.parse(texto)):
        if isinstance(no, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)):
            primeiro = no.body[0] if no.body else None
            if (
                isinstance(primeiro, ast.Expr)
                and isinstance(primeiro.value, ast.Constant)
                and isinstance(primeiro.value.value, str)
            ):
                linhas.update(range(primeiro.lineno, primeiro.end_lineno + 1))
    return linhas


def _achados(caminho: Path) -> list[tuple[int, str, str]]:
    texto = caminho.read_text(encoding="utf-8")
    docstrings = _linhas_de_docstring(texto)
    uf = re.compile(rf"(?<![A-Za-z]){re.escape(estado.UF)}(?![A-Za-z])", re.IGNORECASE)
    saida: list[tuple[int, str, str]] = []
    for token in tokenize.generate_tokens(io.StringIO(texto).readline):
        if token.start[0] in docstrings:
            continue
        if token.type == tokenize.NUMBER:
            if token.string == str(estado.MUNICIPIOS):
                saida.append((token.start[0], "municípios", token.string))
            elif ANO_DE_ELEICAO.fullmatch(token.string):
                saida.append((token.start[0], "ano", token.string))
        elif token.type in (tokenize.STRING, getattr(tokenize, "FSTRING_MIDDLE", -1)):
            if re.search(rf"(?<!\d){estado.MUNICIPIOS}(?!\d)", token.string):
                saida.append((token.start[0], "municípios", str(estado.MUNICIPIOS)))
            for ano in ANO_DE_ELEICAO.findall(token.string):
                saida.append((token.start[0], "ano", ano))
            if uf.search(token.string.strip("\"'rbf")):
                saida.append((token.start[0], "UF", estado.UF))
    return saida


def _permitido(relativo: str, literal: str) -> bool:
    return any(
        item["arquivo"] == relativo and literal in item["literais"] for item in EXCECOES
    )


def test_toda_excecao_tem_motivo_e_existe():
    for item in EXCECOES:
        assert str(item.get("motivo", "")).strip(), f"exceção sem motivo: {item['arquivo']}"
        assert (RAIZ / str(item["arquivo"])).is_file(), (
            f"exceção para arquivo inexistente: {item['arquivo']}"
        )
        assert item.get("literais"), f"exceção sem literais: {item['arquivo']}"


def test_nenhum_fato_do_estado_nem_ano_de_eleicao_como_literal():
    problemas = []
    for caminho in _arquivos():
        relativo = caminho.relative_to(RAIZ).as_posix()
        for linha, tipo, literal in _achados(caminho):
            if not _permitido(relativo, literal):
                problemas.append(f"{relativo}:{linha}: {tipo} {literal}")
    assert not problemas, "literais fora da configuração:\n" + "\n".join(problemas)
