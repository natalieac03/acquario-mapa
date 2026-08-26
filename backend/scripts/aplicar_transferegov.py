#!/usr/bin/env python3
"""Registra o módulo Transferegov sem substituir arquivos-base do backend."""

from __future__ import annotations

from pathlib import Path


BACKEND = Path(__file__).resolve().parent.parent


def insert_before(text: str, marker: str, addition: str, *, label: str) -> str:
    if addition.strip() in text:
        return text
    if marker not in text:
        raise RuntimeError(f"Não foi possível localizar {label}: {marker!r}")
    return text.replace(marker, addition + marker, 1)


def update_config(text: str) -> str:
    if "from pathlib import Path\n" not in text:
        text = insert_before(
            text,
            "from typing import Literal\n",
            "from pathlib import Path\n",
            label="imports do config",
        )
    if "transferegov_duckdb_path:" not in text:
        block = (
            "    # Warehouse Transferegov: somente leitura e opcional no startup.\n"
            "    transferegov_duckdb_path: Path | None = None\n"
            "    transferegov_require_approved: bool = True\n\n"
        )
        text = insert_before(
            text,
            "    # --- Agente de perguntas sobre os dados",
            block,
            label="seção do agente no config",
        )
    return text


def update_router(text: str) -> str:
    if "    transferegov,\n" not in text:
        marker = "from .routes import (\n"
        if marker not in text:
            raise RuntimeError("Formato de app/api/router.py não reconhecido.")
        text = text.replace(marker, marker + "    transferegov,\n", 1)
    include = "api_router.include_router(transferegov.router)"
    if include not in text:
        text = text.rstrip() + f"\n{include}\n"
    return text


def append_line(text: str, line: str) -> str:
    if any(item.strip() == line for item in text.splitlines()):
        return text
    return text.rstrip() + f"\n{line}\n"


def main() -> None:
    targets = {
        "config": BACKEND / "app" / "config.py",
        "router": BACKEND / "app" / "api" / "router.py",
        "requirements": BACKEND / "requirements.txt",
    }
    missing = [str(path) for path in targets.values() if not path.is_file()]
    if missing:
        raise SystemExit("Arquivos-base ausentes:\n- " + "\n- ".join(missing))

    changes = {
        targets["config"]: update_config(targets["config"].read_text(encoding="utf-8")),
        targets["router"]: update_router(targets["router"].read_text(encoding="utf-8")),
        targets["requirements"]: append_line(
            targets["requirements"].read_text(encoding="utf-8"), "duckdb>=1.4,<2"
        ),
    }
    env_example = BACKEND / ".env.example"
    if env_example.is_file():
        env_text = env_example.read_text(encoding="utf-8")
        env_text = append_line(env_text, "TRANSFEREGOV_DUCKDB_PATH=")
        env_text = append_line(env_text, "TRANSFEREGOV_REQUIRE_APPROVED=true")
        changes[env_example] = env_text

    for path, content in changes.items():
        path.write_text(content, encoding="utf-8")
    print("Módulo Transferegov registrado com sucesso.")


if __name__ == "__main__":
    main()
