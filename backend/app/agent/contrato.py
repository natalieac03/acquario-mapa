"""Contrato de ferramentas (tools) do agente, no formato da OpenAI.

A lista nunca é hardcoded: vem de agent-tools.json, para frontend e backend divergirem com
erro visível, não com um catálogo desatualizado escondido no código. Há duas cópias do
arquivo pelo mesmo motivo dos snapshots em backend/data/ (README, "Cópias em backend/data"):
no Railway o serviço `api` tem Root Directory `backend/` e `shared/` fica fora da imagem.
Fora do Railway o da raiz é a fonte da verdade e por isso é tentado primeiro.

O contrato é lido do disco UMA vez por processo e devolvido em cópia (quem monta o payload
pode mexer sem corromper o cache). Falha não é guardada: a próxima chamada tenta de novo.
Depois de trocar o arquivo, reinicie o serviço ou chame limpar_cache_de_ferramentas().
O logger continua "app.api.routes.agent" para os logs não mudarem de origem.
"""

from __future__ import annotations

import copy
import json
import logging
from functools import lru_cache
from pathlib import Path
from typing import Any

from fastapi import HTTPException, status

logger = logging.getLogger("app.api.routes.agent")

SUPPORTED_TOOLS_SCHEMA_VERSION = 1

_BACKEND_DIR = Path(__file__).resolve().parents[2]
_REPO_DIR = _BACKEND_DIR.parent

SHARED_TOOLS_PATH = _REPO_DIR / "shared" / "agent-tools.json"
BUNDLED_TOOLS_PATH = _BACKEND_DIR / "data" / "agent-tools.json"

def tool_file_candidates() -> tuple[Path, ...]:
    return (SHARED_TOOLS_PATH, BUNDLED_TOOLS_PATH)


def load_tool_definitions() -> list[dict[str, Any]]:
    return copy.deepcopy(_carregar_contrato_de_ferramentas())


def limpar_cache_de_ferramentas() -> None:
    _carregar_contrato_de_ferramentas.cache_clear()


@lru_cache(maxsize=1)
def _carregar_contrato_de_ferramentas() -> list[dict[str, Any]]:
    for path in tool_file_candidates():
        if not path.is_file():
            continue
        try:
            document = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as error:
            logger.error("Contrato de tools ilegível em %s: %s", path, error)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=(
                    "O contrato de ferramentas do agente está ilegível. "
                    "Verifique o arquivo agent-tools.json."
                ),
            ) from error
        return _tools_from_document(document, path)

    procurado = " e ".join(str(path) for path in tool_file_candidates())
    logger.error("Contrato de tools não encontrado em: %s", procurado)
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail=(
            "O contrato de ferramentas do agente (agent-tools.json) não foi "
            "encontrado. Publique o arquivo em shared/ e copie para "
            "backend/data/ antes de usar o agente."
        ),
    )


def _tools_from_document(document: Any, path: Path) -> list[dict[str, Any]]:
    def invalid(motivo: str) -> HTTPException:
        logger.error("Contrato de tools inválido em %s: %s", path, motivo)
        return HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"O contrato de ferramentas do agente é inválido: {motivo}",
        )

    if not isinstance(document, dict):
        raise invalid("o arquivo precisa conter um objeto JSON.")
    version = document.get("schemaVersion")
    if version != SUPPORTED_TOOLS_SCHEMA_VERSION:
        raise invalid(
            f"schemaVersion {version!r} não é suportado "
            f"(esperado {SUPPORTED_TOOLS_SCHEMA_VERSION})."
        )
    tools = document.get("tools")
    if not isinstance(tools, list) or not tools:
        raise invalid("a lista 'tools' está vazia ou ausente.")

    definitions: list[dict[str, Any]] = []
    for tool in tools:
        if not isinstance(tool, dict):
            raise invalid("cada item de 'tools' precisa ser um objeto.")
        name = tool.get("name")
        description = tool.get("description")
        parameters = tool.get("parameters")
        if not isinstance(name, str) or not name:
            raise invalid("há uma ferramenta sem 'name'.")
        if not isinstance(description, str) or not description:
            raise invalid(f"a ferramenta {name} está sem 'description'.")
        if not isinstance(parameters, dict):
            raise invalid(f"a ferramenta {name} está sem 'parameters' em JSON Schema.")
        definitions.append(
            {
                "type": "function",
                "function": {
                    "name": name,
                    "description": description,
                    "parameters": parameters,
                },
            }
        )
    return definitions
