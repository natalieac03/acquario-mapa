/**
 * Agente de dados: botão flutuante (arrastável) e o painel de conversa.
 *
 * Sem chave no servidor (status indisponível) o recurso nem aparece. O painel
 * não tem título visível, só ações: o nome acessível vem do aria-label do
 * diálogo. Esc fecha; abrir foca o campo; mensagem nova rola até o fim.
 */
import { Bot, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useDataAgent } from "../hooks/useDataAgent";
import { useArrastoDoBotao } from "./agente/useArrastoDoBotao.ts";
import type { EntradaContextoAgente } from "../utils/agent/index.ts";
import { CabecalhoDoAgente } from "./agente/CabecalhoDoAgente.tsx";
import { ConversaDoAgente } from "./agente/ConversaDoAgente.tsx";
import { CampoDaPergunta } from "./agente/CampoDaPergunta.tsx";




type PropsDoChat = { dados: EntradaContextoAgente };

function useVisao({
  dados,
}: PropsDoChat) {
  const { status, mensagens, pensando, erro, perguntar, limpar } = useDataAgent(
    dados,
  );
  const [aberto, setAberto] = useState(false);
  const [rascunho, setRascunho] = useState("");
  const fimDaLista = useRef<HTMLDivElement | null>(null);
  const campo = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (aberto) campo.current?.focus();
  }, [aberto]);

  useEffect(() => {
    fimDaLista.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [mensagens, pensando]);

  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setAberto(false);
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [aberto]);

  const { posicao, botaoRef, aoPressionar, aoMover, aoSoltar } = useArrastoDoBotao(setAberto);

  const enviar = () => {
    const texto = rascunho.trim();
    if (!texto || pensando) return;
    setRascunho("");
    void perguntar(texto);
  };

  return { dados, status, mensagens, pensando, erro, perguntar, limpar, aberto, setAberto, rascunho, setRascunho, fimDaLista, campo, posicao, botaoRef, aoPressionar, aoMover, aoSoltar, enviar };
}

export type VisaoDoAgente = ReturnType<typeof useVisao>;

export function DataAgentChat(props: PropsDoChat) {
  const visao = useVisao(props);
  if (visao.status.carregando || !visao.status.disponivel) return null;
  const { aberto, posicao, botaoRef, aoPressionar, aoMover, aoSoltar } = visao;

  return (
    <>
      <button
        ref={botaoRef}
        type="button"
        className={posicao ? "agent-fab is-dragged" : "agent-fab"}
        style={posicao ? { left: posicao.x, top: posicao.y } : undefined}
        onPointerDown={aoPressionar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={aoSoltar}
        aria-expanded={aberto}
        aria-controls="painel-agente"
        title="Perguntar sobre os dados · arraste para reposicionar"
      >
        {aberto ? <X size={22} aria-hidden /> : <Bot size={22} aria-hidden />}
        <span className="sr-only">
          {aberto ? "Fechar o agente de dados" : "Abrir o agente de dados"}
        </span>
      </button>

      {aberto && (
        <section
          id="painel-agente"
          className="agent-panel"
          role="dialog"
          aria-label="Agente de dados"
        >
          <CabecalhoDoAgente visao={visao} />

          <ConversaDoAgente visao={visao} />

          <CampoDaPergunta visao={visao} />
        </section>
      )}
    </>
  );
}
