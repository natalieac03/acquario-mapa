/** Corpo da conversa do agente: estado vazio com sugestões, mensagens e erro. */
import { Loader2 } from "lucide-react";
import { ESTADO } from "../../config/estado.ts";
import { PUBLIC_DEMO } from "../../config/publicDemo";
import { RespostaFormatada } from "./comum.tsx";
import { SUGESTOES } from "./sugestoes.ts";
import type { VisaoDoAgente } from "../DataAgentChat.tsx";

export function ConversaDoAgente({ visao }: { visao: VisaoDoAgente }) {
  const { mensagens, pensando, erro, perguntar, fimDaLista } = visao;
  return (
    <>
            <div className="agent-panel__body">
              {mensagens.length === 0 && (
                <div className="agent-empty">
                  <p>
                    Pergunte sobre o eleitorado {ESTADO.de}: respondo só com os
                    dados públicos já carregados na plataforma (TSE e IBGE), e
                    cada número sai do mesmo cálculo que desenha o mapa.
                    {!PUBLIC_DEMO &&
                      " Cadastros de apoiadores aparecem apenas agregados, em grupos de cinco ou mais."}
                  </p>
                  <ul className="agent-suggestions">
                    {SUGESTOES.map((sugestao) => (
                      <li key={sugestao}>
                        <button
                          type="button"
                          onClick={() => void perguntar(sugestao)}
                          disabled={pensando}
                        >
                          {sugestao}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {mensagens.map((mensagem, indice) => (
                <article
                  key={`${mensagem.autor}-${indice}`}
                  className={`agent-message agent-message--${mensagem.autor}`}
                >
                  <div className="agent-message__text">
                    <RespostaFormatada texto={mensagem.texto} />
                  </div>
                </article>
              ))}

              {pensando && (
                <p className="agent-thinking">
                  <Loader2 size={14} className="agent-spin" aria-hidden />
                  Consultando os dados…
                </p>
              )}
              {erro && <p className="agent-error">{erro}</p>}
              <div ref={fimDaLista} />
            </div>
    </>
  );
}
