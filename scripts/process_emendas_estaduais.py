#!/usr/bin/env python3
"""Prepara as emendas ESTADUAIS de um parlamentar para o banco do candidato.

O QUE ESTE ARQUIVO INGERE
-------------------------
O CSV exportado de https://emendas.sistemas.go.gov.br — emendas ao orçamento
DO ESTADO de Goiás, com execução completa (empenho, liquidação, pagamento,
beneficiário, CNPJ e link do processo). É uma fonte DIFERENTE do Transferegov:

  Transferegov (aba Emendas do mapa)   | Este arquivo (banco do candidato)
  emendas federais, todo o parlamento  | emendas estaduais, UM parlamentar
  território = município do PROPONENTE | território = município BENEFICIÁRIO
  orçamento da União                   | orçamento do estado

Os dois NUNCA se somam: origem diferente, orçamento diferente, base
territorial diferente. A vantagem desta fonte é justamente a base — o
"Município Beneficiário" diz onde o dinheiro CHEGOU, que é a pergunta que a
campanha realmente quer responder ("o que a deputada trouxe para cá").

TRÊS REGRAS APRENDIDAS COM O PRÓPRIO ARQUIVO QUE MOTIVOU O SCRIPT
-----------------------------------------------------------------
1. O NOME DO ARQUIVO MENTE. O primeiro CSV recebido chamava-se
   `ementas_2014_BIA.csv` e continha o exercício de 2024. O ano sai SEMPRE da
   coluna "Exercício (Ano)", nunca do nome do arquivo.

2. O GRÃO É (PROCESSO, EMPENHO). "Nº Emenda" repete e "Nº Processo" repete
   (um processo pode ter mais de um empenho). Somar por emenda sem conferir
   isso dobraria valores.

3. PAGO ≠ PROMETIDO. O arquivo traz quatro estágios (previsto, empenhado,
   liquidado, pago) e eles NÃO são intercambiáveis: "o que a deputada
   destinou" é o empenhado; "o que já chegou" é o pago. O snapshot carrega os
   dois, separados, e valida a monotonicidade (pago ≤ liquidado ≤ empenhado)
   — uma violação aqui é sinal de exportação corrompida, não de arredondar.

CORINGA
-------
Nada de nome de candidato no código: o autor sai da coluna "Autor da Emenda"
e vira metadado. O mesmo script prepara o arquivo da Bia, do Edward, de quem
for — é o `--autor` que filtra quando o CSV misturar autores.

USO
---
    python scripts/process_emendas_estaduais.py entrada1.csv [entrada2.csv ...] \\
        [--autor "Bia De Lima"] \\
        [--saida src/data/candidato/emendas-estaduais.json]
"""

# Decisões além das da docstring (que é o --help e não muda):
# - Cabeçalhos do CSV chegam com espaço no fim ("Município Beneficiário "): chave e valor são
#   aparados. Nomes de município vêm em maiúsculas sem acento ('GOIANIA') e são normalizados.
# - Grão (processo, empenho): duplicata exata (dois arquivos com período sobreposto) é
#   descartada; duplicata com valores DIFERENTES é dado inconsistente e vira erro.
# - Valor vazio vira None, NUNCA zero: sem pagamento registrado não é pago em R$ 0, e os totais
#   só somam o que existe.
# - Casamento contra src/data/electorate.json, que é o que o mapa desenha (outra lista arriscaria
#   um código IBGE que o frontend não conhece). Abreviação do sistema estadual ('BOM JESUS') casa
#   por prefixo só quando a correspondência é ÚNICA, como no casamento com o TSE: ambíguo não
#   casa, vai para o relatório e um humano decide.
# - base_territorial é declarada no metadado, como no warehouse: aqui é "beneficiario" (melhor que
#   o proponente do Transferegov), e a interface pode dizer "recursos que chegaram".

from __future__ import annotations

import argparse
import csv
import json
import sys
import unicodedata
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path
from typing import Any

RAIZ = Path(__file__).resolve().parents[1]
ELEITORADO = RAIZ / "src" / "data" / "electorate.json"

COLUNAS_OBRIGATORIAS = {
    "Exercício (Ano)",
    "Órgão",
    "Nº Emenda",
    "Nº Processo",
    "Autor da Emenda",
    "Município Beneficiário",
    "Função (Área)",
    "N° Empenho",
    "Valor Empenho (R$)",
    "Valor Pago (R$)",
}


def normalizar(texto: str) -> str:
    sem_acento = "".join(
        c for c in unicodedata.normalize("NFD", texto or "") if unicodedata.category(c) != "Mn"
    )
    return " ".join(sem_acento.upper().split())


def valor_brl(bruto: str | None) -> float | None:
    texto = (bruto or "").strip()
    if not texto:
        return None
    return round(float(texto.replace(".", "").replace(",", ".")), 2)


def carregar_municipios() -> dict[str, dict[str, str]]:
    dados = json.loads(ELEITORADO.read_text(encoding="utf-8"))
    indice: dict[str, dict[str, str]] = {}
    for codigo, municipio in dados["municipalities"].items():
        indice[normalizar(municipio["name"])] = {"ibge": codigo, "nome": municipio["name"]}
    return indice


def ler_csv(caminho: Path) -> list[dict[str, str]]:
    with caminho.open(encoding="utf-8-sig", newline="") as handle:
        leitor = csv.DictReader(handle, delimiter=";")
        linhas = [
            {(chave or "").strip(): (valor or "").strip() for chave, valor in linha.items()}
            for linha in leitor
        ]
    if not linhas:
        raise SystemExit(f"{caminho}: arquivo vazio.")
    faltando = COLUNAS_OBRIGATORIAS - set(linhas[0])
    if faltando:
        raise SystemExit(
            f"{caminho}: não parece uma exportação de emendas.sistemas.go.gov.br — "
            f"faltam as colunas {sorted(faltando)}."
        )
    return linhas


def _filtrar_autor(
    linhas: list[dict[str, str]], autor_filtro: str | None
) -> list[dict[str, str]]:
    autores = Counter(linha["Autor da Emenda"] for linha in linhas)
    if autor_filtro:
        chave = normalizar(autor_filtro)
        linhas = [linha for linha in linhas if normalizar(linha["Autor da Emenda"]) == chave]
        if not linhas:
            raise SystemExit(
                f"Nenhuma linha do autor {autor_filtro!r}. Autores no arquivo: "
                + ", ".join(sorted(autores))
            )
    elif len(autores) > 1:
        raise SystemExit(
            "O arquivo mistura autores e nenhum --autor foi passado. Este snapshot é DO "
            "CANDIDATO: misturar autores somaria emendas de pessoas diferentes como se "
            "fossem uma. Autores encontrados: " + ", ".join(sorted(autores))
        )
    return linhas


def _sem_duplicatas(linhas: list[dict[str, str]]) -> list[dict[str, str]]:
    vistos: dict[tuple[str, str], dict[str, str]] = {}
    for linha in linhas:
        grao = (linha["Nº Processo"], linha["N° Empenho"])
        if grao in vistos:
            if vistos[grao] == linha:
                continue
            raise SystemExit(
                f"Processo {grao[0]} / empenho {grao[1]} aparece duas vezes com valores "
                "diferentes. Confira a exportação antes de continuar."
            )
        vistos[grao] = linha
    return list(vistos.values())


def _conferir_valores(
    linha: dict[str, str],
    valores: tuple[float | None, float | None, float | None],
    avisos: list[str],
) -> None:
    empenhado, liquidado, pago = valores
    for menor, maior, nomes in (
        (pago, liquidado, "pago > liquidado"),
        (liquidado, empenhado, "liquidado > empenhado"),
    ):
        if menor is not None and maior is not None and menor > maior + 0.01:
            avisos.append(
                f"{nomes} no processo {linha['Nº Processo']} "
                f"(empenho {linha['N° Empenho']}): exportação suspeita."
            )


def _casar_municipio(
    linha: dict[str, str],
    municipios: dict[str, dict[str, str]],
    nao_reconhecidos: Counter[str],
) -> dict[str, str] | None:
    chave_municipio = normalizar(linha["Município Beneficiário"])
    casado = municipios.get(chave_municipio)
    if not casado and chave_municipio:
        candidatos = [
            registro
            for nome, registro in municipios.items()
            if nome.startswith(f"{chave_municipio} ")
        ]
        if len(candidatos) == 1:
            casado = candidatos[0]
    if not casado and chave_municipio:
        nao_reconhecidos[linha["Município Beneficiário"]] += 1
    return casado


def _somar(grupo: dict[str, Any], empenhado: float | None, pago: float | None) -> None:
    grupo["quantidade"] += 1
    grupo["valor_empenhado"] = round(grupo["valor_empenhado"] + (empenhado or 0), 2)
    grupo["valor_pago"] = round(grupo["valor_pago"] + (pago or 0), 2)


def preparar(arquivos: list[Path], autor_filtro: str | None) -> dict[str, Any]:
    municipios = carregar_municipios()
    linhas: list[dict[str, str]] = []
    for caminho in arquivos:
        linhas.extend(ler_csv(caminho))
    linhas = _filtrar_autor(linhas, autor_filtro)
    autor = linhas[0]["Autor da Emenda"]
    registros = _sem_duplicatas(linhas)

    avisos: list[str] = []
    nao_reconhecidos: Counter[str] = Counter()
    emendas: list[dict[str, Any]] = []
    por_municipio: dict[str, dict[str, Any]] = {}
    por_area: dict[str, dict[str, Any]] = defaultdict(
        lambda: {"quantidade": 0, "valor_empenhado": 0.0, "valor_pago": 0.0}
    )

    for linha in registros:
        empenhado = valor_brl(linha["Valor Empenho (R$)"])
        liquidado = valor_brl(linha.get("Valor Liquidado (R$)"))
        pago = valor_brl(linha["Valor Pago (R$)"])
        _conferir_valores(linha, (empenhado, liquidado, pago), avisos)
        casado = _casar_municipio(linha, municipios, nao_reconhecidos)

        emenda = {
            "exercicio": int(linha["Exercício (Ano)"]),
            "numero": linha["Nº Emenda"],
            "processo": linha["Nº Processo"],
            "empenho": linha["N° Empenho"],
            "orgao": linha["Órgão"],
            "area": linha["Função (Área)"] or None,
            "objeto": linha.get("Objeto") or None,
            "beneficiario": linha.get("Beneficiário") or None,
            "municipio_ibge": casado["ibge"] if casado else None,
            "municipio": casado["nome"] if casado else (linha["Município Beneficiário"] or None),
            "valor_empenhado": empenhado,
            "valor_liquidado": liquidado,
            "valor_pago": pago,
            "data_pagamento": linha.get("Data Pagamento") or None,
            "link": linha.get("Documentos Relacionados") or None,
        }
        emendas.append(emenda)

        if casado:
            grupo = por_municipio.setdefault(
                casado["ibge"],
                {
                    "ibge": casado["ibge"],
                    "municipio": casado["nome"],
                    "quantidade": 0,
                    "valor_empenhado": 0.0,
                    "valor_pago": 0.0,
                },
            )
            _somar(grupo, empenhado, pago)

        _somar(por_area[linha["Função (Área)"] or "NÃO INFORMADA"], empenhado, pago)

    exercicios = sorted({e["exercicio"] for e in emendas})
    total_empenhado = round(sum(e["valor_empenhado"] or 0 for e in emendas), 2)
    total_pago = round(sum(e["valor_pago"] or 0 for e in emendas), 2)

    return {
        "metadata": {
            "autor": autor,
            "fonte": "emendas.sistemas.go.gov.br (emendas ao orçamento estadual)",
            "base_territorial": "beneficiario",
            "exercicios": exercicios,
            "status": "ok",
            "gerado_em": date.today().isoformat(),
            "quantidade_emendas": len(emendas),
            "municipios_beneficiados": len(por_municipio),
            "valor_empenhado": total_empenhado,
            "valor_pago": total_pago,
            "avisos": avisos,
            "municipios_nao_reconhecidos": [
                {"nome": nome, "linhas": quantidade}
                for nome, quantidade in nao_reconhecidos.most_common()
            ],
        },
        "por_municipio": sorted(
            por_municipio.values(), key=lambda item: -item["valor_empenhado"]
        ),
        "por_area": [
            {"area": area, **valores}
            for area, valores in sorted(
                por_area.items(), key=lambda item: -item[1]["valor_empenhado"]
            )
        ],
        "emendas": sorted(
            emendas, key=lambda item: -(item["valor_empenhado"] or 0)
        ),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("arquivos", nargs="+", type=Path)
    parser.add_argument("--autor", help="Filtra por autor quando o CSV misturar mais de um")
    parser.add_argument(
        "--saida",
        type=Path,
        default=RAIZ / "src" / "data" / "candidato" / "emendas-estaduais.json",
    )
    args = parser.parse_args()

    resultado = preparar(args.arquivos, args.autor)
    args.saida.parent.mkdir(parents=True, exist_ok=True)
    args.saida.write_text(
        json.dumps(resultado, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    meta = resultado["metadata"]
    print(f"Autor: {meta['autor']}")
    print(f"Exercícios: {', '.join(map(str, meta['exercicios']))}")
    print(f"Emendas: {meta['quantidade_emendas']}")
    print(f"Municípios beneficiados: {meta['municipios_beneficiados']}")
    print(f"Empenhado: R$ {meta['valor_empenhado']:,.2f}")
    print(f"Pago:      R$ {meta['valor_pago']:,.2f}")
    for aviso in meta["avisos"]:
        print(f"[aviso] {aviso}", file=sys.stderr)
    for item in meta["municipios_nao_reconhecidos"]:
        print(
            f"[atenção] município não reconhecido: {item['nome']!r} ({item['linhas']} linhas) — "
            "essas emendas entram nos totais mas ficam FORA do mapa até correção",
            file=sys.stderr,
        )
    print(f"Arquivo: {args.saida}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
