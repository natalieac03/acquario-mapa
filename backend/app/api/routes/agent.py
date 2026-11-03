"""Relé sem estado entre o painel e o OpenRouter.

Regra de ouro do produto: o modelo NUNCA calcula estatística. Ele só escolhe qual consulta
chamar (tool calling); quem calcula é o frontend, com os mesmos motores que desenham o mapa.
Por isso este módulo não guarda conversa, não interpreta resultado de tool e não deriva
número: só encaminha a conversa com o system prompt e as tools que o servidor controla.
Ordem do POST: CSRF quando há sessão (a cota e o crédito são gastos em nome dela; no
PUBLIC_DEMO não há sessão, e com AUTH_REQUIRED=false o verify_csrf dispensa), validação da
conversa inteira, corte, limite pessoal e, por último, o teto do dia: pedido inválido ou
barrado não gasta a cota de ninguém. O upstream é chamado via `relay.` (módulo), que é o
ponto que os testes trocam.
"""

from __future__ import annotations

import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status

from ...agent import relay
from ...agent.contrato import limpar_cache_de_ferramentas, load_tool_definitions
from ...agent.conversa import trim_conversation, validate_conversation
from ...agent.esquemas import AgentChatRequest, AgentChatResponse, AgentStatus
from ...agent.limites import DAILY_CAP_DETAIL, agent_daily_cap, agent_throttle, throttle_key
from ...agent.payload import build_upstream_payload
from ...agent.prompt import AGENT_TEMPERATURE, SYSTEM_PROMPT
from ...config import get_settings
from ...dependencies import AuthContext, verify_csrf
from ...public_demo import get_reader_context

__all__ = [
    "AGENT_TEMPERATURE",
    "SYSTEM_PROMPT",
    "agent_daily_cap",
    "agent_throttle",
    "limpar_cache_de_ferramentas",
    "load_tool_definitions",
    "router",
]

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/agent", tags=["agent"])


@router.get(
    "/status",
    response_model=AgentStatus,
    description="Deixa o frontend esconder o botão quando o agente não está configurado.",
)
def agent_status(
    _context: Annotated[AuthContext | None, Depends(get_reader_context)],
) -> AgentStatus:
    settings = get_settings()
    return AgentStatus(
        enabled=settings.agent_enabled,
        model=settings.agent_model if settings.agent_enabled else None,
    )


@router.post("/chat", response_model=AgentChatResponse)
def agent_chat(
    payload: AgentChatRequest,
    request: Request,
    context: Annotated[AuthContext | None, Depends(get_reader_context)],
) -> AgentChatResponse:
    if context is not None:
        verify_csrf(request, context)
    settings = get_settings()
    if not settings.agent_enabled:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "O agente de perguntas não está configurado nesta instalação. "
                "Defina OPENROUTER_API_KEY no serviço da API para habilitá-lo."
            ),
        )

    chave, limite, janela = throttle_key(request, context, settings)
    if not agent_throttle.consume(chave, limite, janela):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas perguntas em pouco tempo. Aguarde alguns minutos.",
            headers={"Retry-After": str(janela * 60)},
        )

    validate_conversation(payload.messages, settings)
    mensagens = trim_conversation(payload.messages, settings)
    tools = load_tool_definitions()
    upstream_payload = build_upstream_payload(mensagens, tools, settings)

    if not agent_daily_cap.consume():
        logger.warning(
            "Teto diário do agente atingido (%s chamadas).",
            settings.agent_daily_max_requests,
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=DAILY_CAP_DETAIL,
        )


    try:
        document = relay.post_chat_completions(
            upstream_payload,
            api_key=settings.openrouter_api_key or "",
            base_url=settings.openrouter_base_url,
            timeout=settings.agent_timeout_seconds,
        )
        return relay.parse_upstream_response(document, settings.agent_model)
    except relay.UpstreamError as error:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Falha ao consultar o agente: {error}. Tente de novo em instantes.",
        ) from None
