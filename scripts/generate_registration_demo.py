#!/usr/bin/env python3
"""Gera a base SINTÉTICA de cadastros (src/data/campaign-registrations-demo.json).

Nada aqui é dado de pessoa real. Os municípios são do estado configurado e o
código IBGE de cada um sai do src/data/electorate.json, pelo nome; bairros,
prefixos de CEP e pontos aproximados são a parte manual (ver
NEIGHBORHOODS_BY_MUNICIPALITY). Determinístico: rodar de novo produz o mesmo
arquivo, byte a byte.

    python3 scripts/generate_registration_demo.py              grava o arquivo
    python3 scripts/generate_registration_demo.py --saida X    grava em X
    python3 scripts/generate_registration_demo.py --selftest   testa o casamento por nome
"""

# - Único script daqui rodado à mão, fora do gerar_dados.sh (que escolhe um Python 3.11+):
#   rode com Python 3.11 ou mais, o mínimo do projeto (usa datetime.UTC).
# - NEIGHBORHOODS_BY_MUNICIPALITY (reescreva ao trocar de campanha/estado; README, "Estado
#   atendido") é a parte manual: bairro, prefixo de CEP e ponto. O código IBGE e a grafia oficial
#   saem SEMPRE do eleitorado, buscados pelo NOME na hora de gerar; a ordem da lista é só leitura
#   (entram os N maiores eleitorados reais). REGISTRATIONS_PER_MUNICIPALITY segue essa ordem e é
#   o único número proporcional ao tamanho do município.
# - Nome que não casa derruba o script com SystemExit citando qual (com sugestões por prefixo):
#   demonstração com município errado ou de outro estado é pior que nenhuma.
# - chave_de_nome compara sem acento (NFD do latin-1 do TSE), caixa e espaço duplicado, a mesma
#   normalização do ascii_key do process_tse.py para casar TSE com IBGE.
# - --selftest prova o mecanismo (ordem, código EXATO do eleitorado sintético, grafias
#   equivalentes, SystemExit citando o nome que falta) sem tocar src/data; NÃO prova que os nomes
#   da lista são municípios reais: isso só o SystemExit contra o electorate.json de verdade pega.

from __future__ import annotations

import argparse
import json
import sys
import unicodedata
from datetime import UTC, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "src" / "data" / "campaign-registrations-demo.json"
REFERENCE_DATE = datetime(2026, 8, 14, 12, tzinfo=UTC)

sys.path.insert(0, str(Path(__file__).resolve().parent))
from arquivos import escrever_atomico  # noqa: E402
from estado import CODIGO_IBGE, UF  # noqa: E402

NEIGHBORHOODS_BY_MUNICIPALITY: dict[str, list[tuple[str, str, float, float]]] = {
    "Porto Alegre": [
        ("Centro Histórico", "90010", -30.03, -51.23),
        ("Cidade Baixa", "90050", -30.041, -51.219),
        ("Partenon", "90680", -30.058, -51.191),
        ("Restinga", "91790", -30.151, -51.163),
    ],
    "Caxias do Sul": [
        ("Centro", "95020", -29.168, -51.179),
        ("Exposição", "95084", -29.164, -51.191),
        ("Cruzeiro", "95074", -29.172, -51.153),
    ],
    "Canoas": [
        ("Centro", "92010", -29.918, -51.184),
        ("Mathias Velho", "92330", -29.905, -51.197),
        ("Niterói", "92110", -29.946, -51.166),
    ],
    "Pelotas": [
        ("Centro", "96010", -31.765, -52.338),
        ("Fragata", "96030", -31.759, -52.371),
    ],
    "Santa Maria": [
        ("Centro", "97010", -29.687, -53.807),
        ("Camobi", "97105", -29.713, -53.717),
    ],
    "Gravataí": [
        ("Centro", "94010", -29.944, -50.992),
        ("Morada do Vale", "94085", -29.915, -51.046),
    ],
    "Viamão": [
        ("Centro", "94410", -30.081, -51.024),
        ("Santa Isabel", "94480", -30.069, -51.098),
    ],
    "Novo Hamburgo": [
        ("Centro", "93510", -29.685, -51.132),
        ("Canudos", "93542", -29.687, -51.101),
    ],
    "São Leopoldo": [
        ("Centro", "93010", -29.761, -51.148),
        ("Feitoria", "93052", -29.75, -51.111),
    ],
    "Rio Grande": [
        ("Centro", "96200", -32.034, -52.099),
        ("Cassino", "96205", -32.183, -52.163),
    ],
    "Passo Fundo": [
        ("Centro", "99010", -28.263, -52.407),
        ("São Cristóvão", "99062", -28.273, -52.379),
    ],
    "Alvorada": [
        ("Centro", "94810", -29.991, -51.08),
        ("Formoza", "94818", -30.006, -51.07),
    ],
    "Cachoeirinha": [
        ("Centro", "94910", -29.95, -51.093),
        ("Vila City", "94935", -29.941, -51.107),
    ],
    "Santa Cruz do Sul": [
        ("Centro", "96810", -29.718, -52.426),
        ("Universitário", "96815", -29.7, -52.438),
    ],
    "Bento Gonçalves": [
        ("Centro", "95700", -29.169, -51.519),
        ("São Bento", "95703", -29.157, -51.516),
    ],
    "Uruguaiana": [
        ("Centro", "97501", -29.755, -57.087),
        ("São João", "97502", -29.77, -57.072),
    ],
    "Bagé": [
        ("Centro", "96400", -31.331, -54.107),
        ("Getúlio Vargas", "96412", -31.317, -54.118),
    ],
    "Erechim": [
        ("Centro", "99700", -27.634, -52.274),
        ("Três Vendas", "99713", -27.616, -52.279),
    ],
}

REGISTRATIONS_PER_MUNICIPALITY = [
    48, 30, 24, 22, 20, 18, 16, 16, 15, 14, 14, 12, 12, 11, 10, 9, 8, 7,
]

SOURCES = ("field", "event", "digital", "referral")
STATUSES = ("pending", "contacted", "completed", "completed", "contacted")
CHANNELS = ("formulario_web", "ficha_de_campo", "qr_code_evento")


def chave_de_nome(valor: str) -> str:
    decomposto = unicodedata.normalize("NFKD", valor)
    sem_acento = "".join(c for c in decomposto if not unicodedata.combining(c))
    return " ".join(sem_acento.split()).upper()


def resolve_locations(
    electorate: dict,
) -> list[tuple[str, str, int, list[tuple[str, str, float, float]]]]:
    por_chave = {
        chave_de_nome(registro["name"]): (ibge_code, registro)
        for ibge_code, registro in electorate["municipalities"].items()
    }

    resolvidos = []
    for (nome, bairros), contagem in zip(
        NEIGHBORHOODS_BY_MUNICIPALITY.items(), REGISTRATIONS_PER_MUNICIPALITY, strict=False
    ):
        encontrado = por_chave.get(chave_de_nome(nome))
        if encontrado is None:
            alvo = chave_de_nome(nome)
            parecidos = sorted(
                registro["name"]
                for chave, (_, registro) in por_chave.items()
                if chave.startswith(alvo[:4]) or alvo.startswith(chave[:4])
            )[:5]
            dica = (
                f" Nomes parecidos no eleitorado: {', '.join(parecidos)}."
                if parecidos
                else ""
            )
            raise SystemExit(
                f"Município '{nome}' da lista de demonstração não existe no "
                "eleitorado gerado (src/data/electorate.json). Nome com erro de "
                "grafia, ou lista escrita para outro estado — reescreva "
                "NEIGHBORHOODS_BY_MUNICIPALITY em "
                "scripts/generate_registration_demo.py com municípios reais "
                f"desta instalação.{dica}"
            )
        ibge_code, registro = encontrado
        resolvidos.append((ibge_code, registro["name"], contagem, bairros))
    return resolvidos


def main(saida: Path = OUTPUT) -> None:
    electorate = json.loads(
        (ROOT / "src" / "data" / "electorate.json").read_text(encoding="utf-8")
    )
    locations = resolve_locations(electorate)

    records = []
    sequence = 1
    for municipality_id, municipality_name, count, neighborhoods in locations:
        for index in range(count):
            bairro = neighborhoods[index % len(neighborhoods)]
            neighborhood, cep_prefix, latitude, longitude = bairro
            age_days = (index * 7 + sequence * 3) % 150
            created_at = REFERENCE_DATE - timedelta(days=age_days, hours=index % 9)
            consent_at = created_at - timedelta(minutes=5)
            records.append(
                {
                    "id": f"demo-{sequence:04d}",
                    "municipalityId": municipality_id,
                    "municipalityName": municipality_name,
                    "cepPrefix": cep_prefix,
                    "neighborhood": neighborhood,
                    "latitude": round(latitude + ((index % 3) - 1) * 0.001, 3),
                    "longitude": round(longitude + ((index % 5) - 2) * 0.001, 3),
                    "geocodePrecision": "cep_centroid",
                    "source": SOURCES[(index + sequence) % len(SOURCES)],
                    "followUpStatus": STATUSES[(index + sequence) % len(STATUSES)],
                    "consentAt": consent_at.isoformat().replace("+00:00", "Z"),
                    "consentChannel": CHANNELS[(index + sequence) % len(CHANNELS)],
                    "consentVersion": "demo-v1",
                    "retentionUntil": (created_at + timedelta(days=365)).date().isoformat(),
                    "createdAt": created_at.isoformat().replace("+00:00", "Z"),
                    "revokedAt": None,
                }
            )
            sequence += 1

    payload = {
        "metadata": {
            "mode": "synthetic-demo",
            "state": UF,
            "referenceDate": REFERENCE_DATE.date().isoformat(),
            "privacyThreshold": 5,
            "recordCount": len(records),
            "municipalityCount": len(locations),
            "generatedAt": REFERENCE_DATE.isoformat().replace("+00:00", "Z"),
            "warning": (
                "Dados totalmente sintéticos para demonstração; não representam pessoas reais."
            ),
        },
        "records": records,
    }

    escrever_atomico(
        (json.dumps(payload, ensure_ascii=False, indent=2) + "\n").encode("utf-8"), saida
    )
    print(f"{len(records)} cadastros sintéticos gravados em {saida}")


def _selftest() -> int:
    falhas: list[str] = []

    nomes = list(NEIGHBORHOODS_BY_MUNICIPALITY.keys())
    codigo_esperado = {
        nome: f"{CODIGO_IBGE}{9000 + indice}" for indice, nome in enumerate(nomes)
    }
    eleitorado_sintetico = {
        "municipalities": {
            codigo: {"name": nome, "electorate": 100_000 - indice}
            for indice, (nome, codigo) in enumerate(codigo_esperado.items())
        }
    }
    falhas.extend(_conferir_casamento(eleitorado_sintetico, nomes, codigo_esperado))
    falhas.extend(_conferir_grafia(eleitorado_sintetico, nomes, codigo_esperado))
    falhas.extend(_conferir_ausencia(eleitorado_sintetico, nomes))

    if falhas:
        print("FALHOU:")
        for falha in falhas:
            print(f"  - {falha}")
        return 1

    print(f"resolve_locations: {len(nomes)} municípios casados corretamente por nome,")
    print("e a ausência de um nome derruba o script citando qual foi.")
    return 0


def _conferir_casamento(
    eleitorado_sintetico: dict, nomes: list[str], codigo_esperado: dict[str, str]
) -> list[str]:
    falhas: list[str] = []
    resolvidos = resolve_locations(eleitorado_sintetico)
    if len(resolvidos) != len(nomes):
        falhas.append(
            f"esperava {len(nomes)} municípios resolvidos, saíram {len(resolvidos)}"
        )
    for (ibge_code, nome_resolvido, contagem, bairros), nome_esperado in zip(
        resolvidos, nomes, strict=False
    ):
        if nome_resolvido != nome_esperado:
            falhas.append(f"nome resolvido '{nome_resolvido}' != '{nome_esperado}'")
        if ibge_code != codigo_esperado[nome_esperado]:
            falhas.append(
                f"{nome_esperado}: código '{ibge_code}' != "
                f"'{codigo_esperado[nome_esperado]}' (associação errada, não só "
                "prefixo)"
            )
        if contagem <= 0:
            falhas.append(f"{nome_esperado}: contagem de cadastros {contagem} <= 0")
        if not bairros:
            falhas.append(f"{nome_esperado}: lista de bairros vazia")
    return falhas


def _conferir_grafia(
    eleitorado_sintetico: dict, nomes: list[str], codigo_esperado: dict[str, str]
) -> list[str]:
    falhas: list[str] = []
    eleitorado_variado = {
        "municipalities": {
            codigo: {
                "name": unicodedata.normalize("NFD", f"  {registro['name'].upper()} "),
                "electorate": registro["electorate"],
            }
            for codigo, registro in eleitorado_sintetico["municipalities"].items()
        }
    }
    try:
        variados = resolve_locations(eleitorado_variado)
        if len(variados) != len(nomes):
            falhas.append(
                f"grafia equivalente resolveu {len(variados)} de {len(nomes)}"
            )
        for (ibge_code, _nome, _contagem, _bairros), nome_esperado in zip(
            variados, nomes, strict=False
        ):
            if ibge_code != codigo_esperado[nome_esperado]:
                falhas.append(
                    f"{nome_esperado}: grafia equivalente casou com código errado"
                )
    except SystemExit as erro:
        falhas.append(f"acento decomposto/caixa/espaço quebrou o casamento: {erro}")
    return falhas


def _conferir_ausencia(eleitorado_sintetico: dict, nomes: list[str]) -> list[str]:
    falhas: list[str] = []
    primeiro_nome = nomes[0]
    eleitorado_incompleto = {
        "municipalities": {
            codigo: registro
            for codigo, registro in eleitorado_sintetico["municipalities"].items()
            if registro["name"] != primeiro_nome
        }
    }
    try:
        resolve_locations(eleitorado_incompleto)
        falhas.append(
            f"eleitorado sem '{primeiro_nome}' deveria ter derrubado o script "
            "e não derrubou"
        )
    except SystemExit as erro:
        if primeiro_nome not in str(erro):
            falhas.append(
                f"SystemExit não citou o nome que faltou ('{primeiro_nome}'): {erro}"
            )
    return falhas


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--saida", type=Path, default=OUTPUT)
    parser.add_argument("--selftest", action="store_true")
    argumentos = parser.parse_args()
    if argumentos.selftest:
        sys.exit(_selftest())
    main(argumentos.saida.resolve())
