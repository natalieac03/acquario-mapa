/** Cabeçalho do painel do agente: só ações (limpar conversa, fechar), sem título. */
import { Trash2, X } from "lucide-react";
import type { VisaoDoAgente } from "../DataAgentChat.tsx";

export function CabecalhoDoAgente({ visao }: { visao: VisaoDoAgente }) {
  const { mensagens, limpar, setAberto } = visao;
  return (
    <>
            <header className="agent-panel__header agent-panel__header--enxuto">
              <div className="agent-panel__actions">
                {mensagens.length > 0 && (
                  <button
                    type="button"
                    onClick={limpar}
                    title="Limpar conversa"
                    className="agent-icon-button"
                  >
                    <Trash2 size={16} aria-hidden />
                    <span className="sr-only">Limpar conversa</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAberto(false)}
                  title="Fechar"
                  className="agent-icon-button"
                >
                  <X size={16} aria-hidden />
                  <span className="sr-only">Fechar</span>
                </button>
              </div>
            </header>
    </>
  );
}
