"""Limites do agente: cota por quem pergunta e teto global diário ao upstream.

AgentThrottle tem o desenho do LoginThrottle (janela deslizante em memória) e consome numa
tacada só (verifica e registra sob lock, sem corrida entre threads). Mora aqui, e não em
security.py, porque a chave é outra: por usuário autenticado no modo normal, por IP no
PUBLIC_DEMO (lá não há usuário, e contar por um usuário único tornaria a cota global), com
teto próprio; os prefixos da chave separam os dois espaços para um não consumir o outro.
AgentDailyCap é o teto global de chamadas por dia (UTC), para todo mundo junto.
"""

from __future__ import annotations

import threading
from collections import defaultdict, deque
from datetime import UTC, date, datetime, timedelta

from fastapi import Request

from ..config import Settings, get_settings
from ..dependencies import AuthContext
from ..public_demo import client_ip


class AgentThrottle:
    def __init__(self) -> None:
        self._hits: dict[str, deque[datetime]] = defaultdict(deque)
        self._lock = threading.Lock()

    def consume(
        self,
        key: str,
        max_requests: int | None = None,
        window_minutes: int | None = None,
    ) -> bool:
        settings = get_settings()
        limite = max_requests if max_requests is not None else settings.agent_max_requests
        janela = window_minutes if window_minutes is not None else settings.agent_window_minutes
        now = datetime.now(UTC)
        cutoff = now - timedelta(minutes=janela)
        with self._lock:
            hits = self._hits[key]
            while hits and hits[0] < cutoff:
                hits.popleft()
            if len(hits) >= limite:
                return False
            hits.append(now)
            return True

    def clear(self, key: str | None = None) -> None:
        with self._lock:
            if key is None:
                self._hits.clear()
            else:
                self._hits.pop(key, None)


agent_throttle = AgentThrottle()


class AgentDailyCap:
    def __init__(self) -> None:
        self._dia: date | None = None
        self._contagem = 0
        self._lock = threading.Lock()

    def consume(self) -> bool:
        limite = get_settings().agent_daily_max_requests
        hoje = datetime.now(UTC).date()
        with self._lock:
            if self._dia != hoje:
                self._dia = hoje
                self._contagem = 0
            if self._contagem >= limite:
                return False
            self._contagem += 1
            return True

    def clear(self) -> None:
        with self._lock:
            self._dia = None
            self._contagem = 0


agent_daily_cap = AgentDailyCap()
DAILY_CAP_DETAIL = "O agente atingiu o limite diário desta instalação."


def throttle_key(
    request: Request,
    context: AuthContext | None,
    settings: Settings,
) -> tuple[str, int, int]:
    if settings.public_demo or context is None:
        return (
            f"ip:{client_ip(request)}",
            settings.public_demo_agent_max_requests,
            settings.public_demo_agent_window_minutes,
        )
    return (
        f"user:{context.user.id}",
        settings.agent_max_requests,
        settings.agent_window_minutes,
    )
