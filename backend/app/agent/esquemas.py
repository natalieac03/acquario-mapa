"""Esquemas Pydantic do corpo do /agent/chat.

Mensagem: extra="ignore", porque o cliente ecoa a mensagem do turno anterior e campos extras
do provedor não podem derrubar a conversa. Corpo do pedido: extra="forbid", a trava contra
override (model, temperature, tools ou system no corpo são recusados, não ignorados).
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class AgentToolCallFunction(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str = Field(min_length=1, max_length=64)
    arguments: str = Field(default="", max_length=4000)


class AgentToolCall(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=1, max_length=128)
    type: Literal["function"] = "function"
    function: AgentToolCallFunction


class AgentMessage(BaseModel):
    model_config = ConfigDict(extra="ignore")

    role: str = Field(min_length=1, max_length=32)
    content: str | None = Field(default=None, max_length=100_000)
    tool_calls: list[AgentToolCall] | None = None
    tool_call_id: str | None = Field(default=None, max_length=128)


class AgentChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    messages: list[AgentMessage] = Field(min_length=1)


class AgentAssistantMessage(BaseModel):
    role: Literal["assistant"] = "assistant"
    content: str | None = None
    tool_calls: list[AgentToolCall] | None = None


class AgentChatResponse(BaseModel):
    message: AgentAssistantMessage
    finish_reason: str | None = None
    model: str


class AgentStatus(BaseModel):
    enabled: bool
    model: str | None = None
