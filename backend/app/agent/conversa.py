"""Validação e corte da conversa que o cliente manda ao agente.

O teto de mensagens/caracteres existe para conter custo do provedor: estourou, descarta o
começo da conversa (em vez de recusar) e segue. O corte cai sempre numa fronteira de `user`:
um `tool` só faz sentido depois do `assistant` que o pediu, e cortar o par faz o provedor
recusar ("tool message without preceding tool_calls"). A ÚLTIMA mensagem nunca é
descartada; se ela sozinha estoura o limite, aí é recusa, com texto sobre a pergunta.
System prompt vindo do cliente é recusado: ele é montado no servidor, e aceitar um deixaria
o modelo ser instruído a responder número de cabeça.
HTTP_413 aceita os dois nomes do Starlette (REQUEST_ENTITY_TOO_LARGE/CONTENT_TOO_LARGE).
"""

from __future__ import annotations

from fastapi import HTTPException, status

from ..config import Settings
from .esquemas import AgentMessage

CLIENT_ROLES = ("user", "assistant", "tool")
HTTP_413 = getattr(status, "HTTP_413_CONTENT_TOO_LARGE", None) or 413


def _reject(detail: str, *, code: int = status.HTTP_400_BAD_REQUEST) -> HTTPException:
    return HTTPException(status_code=code, detail=detail)


def _message_size(message: AgentMessage) -> int:
    size = len(message.content or "")
    for call in message.tool_calls or []:
        size += len(call.function.name) + len(call.function.arguments)
    return size


def _primeira_mensagem_valida(messages: list[AgentMessage]) -> int:
    for indice, message in enumerate(messages):
        if message.role == "user":
            return indice
    return len(messages)


def trim_conversation(
    messages: list[AgentMessage], settings: Settings
) -> list[AgentMessage]:
    if not messages:
        return messages

    ultima_sozinha = _message_size(messages[-1])
    if ultima_sozinha > settings.agent_max_chars:
        raise _reject(
            f"Esta pergunta sozinha tem {ultima_sozinha} caracteres e o limite "
            f"é {settings.agent_max_chars}. Divida em perguntas menores.",
            code=HTTP_413,
        )

    atual = list(messages)
    while True:
        excedeu_mensagens = len(atual) > settings.agent_max_messages
        excedeu_tamanho = (
            sum(_message_size(message) for message in atual)
            > settings.agent_max_chars
        )
        if not (excedeu_mensagens or excedeu_tamanho):
            return atual
        corte = _primeira_mensagem_valida(atual[1:])
        proximo = atual[1 + corte :]
        if not proximo:
            return atual[-1:]
        atual = proximo


def validate_conversation(messages: list[AgentMessage], settings: Settings) -> None:

    for message in messages:
        if message.role == "system":
            raise _reject(
                "Mensagens com papel 'system' não são aceitas: as instruções do "
                "agente são definidas pelo servidor."
            )
        if message.role not in CLIENT_ROLES:
            raise _reject(
                f"Papel de mensagem inválido: {message.role!r}. "
                "Use apenas 'user', 'assistant' ou 'tool'."
            )
        if message.role == "user" and not (message.content or "").strip():
            raise _reject("Toda mensagem do usuário precisa de texto.")
        if message.role == "tool" and not message.tool_call_id:
            raise _reject("Toda mensagem de resultado de ferramenta precisa de tool_call_id.")
