"""Entrada e saída comuns aos processadores dos pacotes do TSE (fonte única).

Os pacotes do TSE são CSV ISO-8859-1, separador ";", campos entre aspas,
publicados soltos ou dentro de ZIP. A leitura é em streaming (DictReader sobre
o stream do ZIP): pacotes de centenas de MB nunca são carregados inteiros.

- open_csv devolve (nome lido, DictReader) e, dentro do ZIP, exige exatamente
  um .csv (find_member: um membro com o sufixo, nem zero nem dois).
- parse_int: célula vazia vale 0; qualquer outro texto não numérico é erro.
- sha256_file lê em blocos de 1 MB.
- write_json_atomic grava via arquivos.escrever_atomico (0644); sem `indent`
  sai compacto (separadores sem espaço, formato dos snapshots grandes).
"""

from __future__ import annotations

import csv
import hashlib
import io
import json
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any, BinaryIO
from zipfile import ZipFile

from arquivos import escrever_atomico

SOURCE_ENCODING = "latin-1"


def csv_reader(raw: BinaryIO) -> csv.DictReader:
    text = io.TextIOWrapper(raw, encoding=SOURCE_ENCODING, newline="")
    return csv.DictReader(text, delimiter=";", quotechar='"')


def find_member(archive: ZipFile, suffix: str, label: str) -> str:
    matches = [name for name in archive.namelist() if name.lower().endswith(suffix)]
    if len(matches) != 1:
        raise RuntimeError(
            f"Esperado exatamente um {label} terminado em {suffix!r}; "
            f"encontrados: {matches}"
        )
    return matches[0]


@contextmanager
def open_csv(path: Path, label: str) -> Iterator[tuple[str, csv.DictReader]]:
    if path.suffix.lower() == ".zip":
        with ZipFile(path) as archive:
            member = find_member(archive, ".csv", label)
            with archive.open(member) as raw:
                yield member, csv_reader(raw)
    else:
        with path.open("rb") as raw:
            yield path.name, csv_reader(raw)


def parse_int(value: str | None, field: str, row_number: int) -> int:
    raw = (value or "").strip()
    try:
        return int(raw or "0")
    except ValueError as error:
        raise ValueError(
            f"Valor inválido em {field}, linha {row_number}: {raw!r}"
        ) from error


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def write_json_atomic(payload: dict[str, Any], output: Path, *, indent: int | None = None) -> None:
    if indent is None:
        serialized = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    else:
        serialized = json.dumps(payload, ensure_ascii=False, indent=indent)
    escrever_atomico((serialized + "\n").encode("utf-8"), output)
