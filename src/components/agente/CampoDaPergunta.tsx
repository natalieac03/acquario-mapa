/** Campo da pergunta ao agente: Enter envia; Shift+Enter quebra linha. */
import { Send } from "lucide-react";
import { ESTADO } from "../../config/estado.ts";
import type { VisaoDoAgente } from "../DataAgentChat.tsx";

export function CampoDaPergunta({ visao }: { visao: VisaoDoAgente }) {
  const { pensando, rascunho, setRascunho, campo, enviar } = visao;
  return (
    <>
            <footer className="agent-panel__footer">
              <textarea
                ref={campo}
                value={rascunho}
                onChange={(evento) => setRascunho(evento.target.value)}
                onKeyDown={(evento) => {
                  if (evento.key === "Enter" && !evento.shiftKey) {
                    evento.preventDefault();
                    enviar();
                  }
                }}
                placeholder={`Ex.: em ${ESTADO.capital.nome}, quais bairros votaram mais à esquerda?`}
                rows={2}
                disabled={pensando}
                aria-label="Sua pergunta"
              />
              <button
                type="button"
                onClick={enviar}
                disabled={pensando || !rascunho.trim()}
                className="agent-send"
                title="Enviar pergunta"
              >
                <Send size={16} aria-hidden />
                <span className="sr-only">Enviar</span>
              </button>
            </footer>
    </>
  );
}
