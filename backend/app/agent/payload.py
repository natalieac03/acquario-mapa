"""Monta o payload enviado ao OpenRouter.

Cada mensagem é reconstruída campo a campo: nada do cliente é repassado cru.
"""

from __future__ import annotations

from typing import Any

from ..config import Settings
from .esquemas import AgentMessage
from .prompt import AGENT_TEMPERATURE, SYSTEM_PROMPT


def _outbound_message(message: AgentMessage) -> dict[str, Any]:
    if message.role == "assistant":
        payload: dict[str, Any] = {"role": "assistant", "content": message.content or ""}
        if message.tool_calls:
            payload["tool_calls"] = [
                {
                    "id": call.id,
                    "type": "function",
                    "function": {
                        "name": call.function.name,
                        "arguments": call.function.arguments,
                    },
                }
                for call in message.tool_calls
            ]
        return payload
    if message.role == "tool":
        return {
            "role": "tool",
            "tool_call_id": message.tool_call_id,
            "content": message.content or "",
        }
    return {"role": "user", "content": message.content or ""}


def build_upstream_payload(
    messages: list[AgentMessage],
    tools: list[dict[str, Any]],
    settings: Settings,
) -> dict[str, Any]:
    return {
        "model": settings.agent_model,
        "temperature": AGENT_TEMPERATURE,
        "max_tokens": settings.agent_max_output_tokens,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            *(_outbound_message(message) for message in messages),
        ],
        "tools": tools,
        "tool_choice": "auto",
    }
