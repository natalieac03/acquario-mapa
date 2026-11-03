"""Conversa HTTP com o OpenRouter e leitura da resposta.

post_chat_completions é a única função que fala com a rede, isolada para ser trocada nos
testes. Toda exceção vira UpstreamError com texto próprio, e do erro HTTP só o código vai
para o log: corpo de erro do provedor costuma ecoar a chave enviada e não pode vazar.
Da resposta copia-se só o que o painel precisa, nunca o corpo do provedor.
O logger continua "app.api.routes.agent" para os logs não mudarem de origem.
"""

from __future__ import annotations

import json
import logging
import urllib.error
import urllib.request
from typing import Any

from app import candidata

from .esquemas import AgentAssistantMessage, AgentChatResponse, AgentToolCall, AgentToolCallFunction

logger = logging.getLogger("app.api.routes.agent")


class UpstreamError(Exception):
    pass


def post_chat_completions(
    payload: dict[str, Any],
    *,
    api_key: str,
    base_url: str,
    timeout: float,
) -> dict[str, Any]:
    request = urllib.request.Request(  # noqa: S310 - esquema validado no Settings
        url=f"{base_url}/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "X-Title": candidata.MARCA,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:  # noqa: S310
            body = response.read()
    except urllib.error.HTTPError as error:
        logger.warning("OpenRouter respondeu %s", error.code)
        raise UpstreamError(f"o serviço de IA respondeu com erro {error.code}") from None
    except TimeoutError as error:
        logger.warning("OpenRouter estourou o tempo limite de %ss", timeout)
        raise UpstreamError("o serviço de IA não respondeu a tempo") from error
    except urllib.error.URLError as error:
        logger.warning("Falha de rede ao chamar o OpenRouter: %s", error.reason)
        raise UpstreamError("não foi possível alcançar o serviço de IA") from None
    except OSError as error:
        logger.warning("Falha de rede ao chamar o OpenRouter: %s", type(error).__name__)
        raise UpstreamError("não foi possível alcançar o serviço de IA") from None

    try:
        document = json.loads(body.decode("utf-8"))
    except (UnicodeDecodeError, ValueError) as error:
        raise UpstreamError("o serviço de IA devolveu uma resposta ilegível") from error
    if not isinstance(document, dict):
        raise UpstreamError("o serviço de IA devolveu uma resposta inesperada")
    return document


def parse_upstream_response(document: dict[str, Any], fallback_model: str) -> AgentChatResponse:
    if isinstance(document.get("error"), dict):
        raise UpstreamError("o serviço de IA recusou a solicitação")
    choices = document.get("choices")
    if not isinstance(choices, list) or not choices or not isinstance(choices[0], dict):
        raise UpstreamError("o serviço de IA devolveu uma resposta sem conteúdo")
    choice = choices[0]
    message = choice.get("message")
    if not isinstance(message, dict):
        raise UpstreamError("o serviço de IA devolveu uma resposta sem conteúdo")

    tool_calls: list[AgentToolCall] = []
    for raw_call in message.get("tool_calls") or []:
        if not isinstance(raw_call, dict):
            continue
        function = raw_call.get("function")
        if not isinstance(function, dict):
            continue
        tool_calls.append(
            AgentToolCall(
                id=str(raw_call.get("id") or "")[:128] or "call_0",
                type="function",
                function=AgentToolCallFunction(
                    name=str(function.get("name") or "")[:64],
                    arguments=str(function.get("arguments") or "")[:4000],
                ),
            )
        )

    content = message.get("content")
    model = document.get("model")
    return AgentChatResponse(
        message=AgentAssistantMessage(
            content=content if isinstance(content, str) and content else None,
            tool_calls=tool_calls or None,
        ),
        finish_reason=(
            choice.get("finish_reason") if isinstance(choice.get("finish_reason"), str) else None
        ),
        model=model if isinstance(model, str) and model else fallback_model,
    )
