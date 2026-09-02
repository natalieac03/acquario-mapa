"""Emite o system prompt e a lista de tools EXATAMENTE como o relé os monta.

Por que existe, em vez de o arnês montar o payload por conta própria: porque
uma avaliação que escreve o próprio prompt mede um agente que não existe. O
prompt de produção é montado em `backend/app/api/routes/agent.py` e cresce
junto com o produto; uma cópia no arnês envelheceria em silêncio e a nota
passaria a descrever a régua, não a tela.

Aqui nada é copiado: o módulo do backend é IMPORTADO e o que ele já montou é
impresso em JSON. Se o prompt mudar amanhã, este script emite o novo sem ser
tocado — que é justamente a propriedade que a avaliação precisa ter para
continuar comparável a si mesma.

O arnês chama isto uma vez por rodada:

    python3 scripts/eval/payload.py

Saída: {"model", "maxTokens", "temperature", "systemPrompt", "tools"}.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(RAIZ / "backend"))


def main() -> int:
    from app.api.routes import agent
    from app.config import get_settings

    settings = get_settings()

    # A MESMA função que a rota usa para converter o contrato no formato do
    # provedor — inclusive as validações que recusam ferramenta malformada.
    caminho = (
        agent.SHARED_TOOLS_PATH
        if agent.SHARED_TOOLS_PATH.is_file()
        else agent.BUNDLED_TOOLS_PATH
    )
    documento = json.loads(caminho.read_text(encoding="utf-8"))
    tools = agent._tools_from_document(documento, caminho)  # noqa: SLF001

    json.dump(
        {
            "model": settings.agent_model,
            "maxTokens": settings.agent_max_output_tokens,
            "temperature": agent.AGENT_TEMPERATURE,
            "systemPrompt": agent.SYSTEM_PROMPT,
            "tools": tools,
            "contratoUsado": str(caminho.relative_to(RAIZ)),
        },
        sys.stdout,
        ensure_ascii=False,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
