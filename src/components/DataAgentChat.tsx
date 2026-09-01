import { Bot, Loader2, Send, Trash2, X } from "lucide-react";
import { ESTADO } from "../config/estado.ts";
import { CANDIDATA, FLEXAO } from "../config/campanha.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { useDataAgent } from "../hooks/useDataAgent";
import type { EntradaContextoAgente } from "../utils/agentTools";
import { formatarRespostaAgente, type TrechoAgente } from "../utils/agentText";

/**
 * Botão flutuante e painel de conversa do agente de dados.
 *
 * O agente responde só com o que está carregado na plataforma; a procedência
 * (fonte, pleito e ano) vem no próprio texto, exigida pelo system prompt. As
 * ferramentas consultadas ficam em `mensagem.ferramentas` só para depuração.
 * Sem chave no servidor, o componente não renderiza nada.
 */

/*
 * Sugestões prontas: apenas o estado configurado e apenas o que o contrato
 * (shared/agent-tools.json) responde, incluindo comparação de até 3 municípios
 * e as emendas parlamentares da candidatura.
 *
 * As duas de emenda usam o vocabulário exato do dado — "destinou" e
 * "desembolsado pela União". A sugestão é a primeira frase que o usuário lê:
 * se ela disser "recebeu", ensina a pergunta errada e a conversa inteira
 * herda o vício.
 */
const SUGESTOES = [
  `Quais os três bairros que mais votam ${FLEXAO.na} ${CANDIDATA.nomeTratamento} em ${ESTADO.capital.nome}?`,
  `Quanto ${CANDIDATA.nomeTratamento} destinou em emendas e quanto foi desembolsado pela União?`,
  `Para quais municípios de ${ESTADO.nome} ${FLEXAO.ela} mais destinou emendas?`,
  `Qual o retrato de ${ESTADO.capital.nome}?`,
  `Quais os maiores municípios de ${ESTADO.nome} em eleitorado?`,
  `Onde o índice ideológico é mais à esquerda em ${ESTADO.nome}?`,
];

/** Trechos de uma linha: negrito vira <strong>, o resto é texto. */
function Trechos(props: { trechos: TrechoAgente[] }) {
  return (
    <>
      {props.trechos.map((trecho, indice) =>
        trecho.forte ? (
          <strong key={indice}>{trecho.texto}</strong>
        ) : (
          <span key={indice}>{trecho.texto}</span>
        ),
      )}
    </>
  );
}

/**
 * Resposta do agente em blocos legíveis.
 *
 * O modelo às vezes devolve Markdown, então o texto vira elementos React.
 * Nunca HTML por string: o conteúdo vem de fora.
 */
function RespostaFormatada(props: { texto: string }) {
  const blocos = useMemo(() => formatarRespostaAgente(props.texto), [props.texto]);
  return (
    <>
      {blocos.map((bloco, indice) => {
        if (bloco.tipo === "titulo") {
          return (
            <p className="agent-message__titulo" key={indice}>
              <Trechos trechos={bloco.trechos} />
            </p>
          );
        }
        if (bloco.tipo === "lista") {
          const Lista = bloco.ordenada ? "ol" : "ul";
          return (
            <Lista className="agent-message__lista" key={indice}>
              {bloco.itens.map((item, posicao) => (
                <li key={posicao}>
                  <Trechos trechos={item} />
                </li>
              ))}
            </Lista>
          );
        }
        return (
          <p key={indice}>
            <Trechos trechos={bloco.trechos} />
          </p>
        );
      })}
    </>
  );
}

export function DataAgentChat(props: { dados: EntradaContextoAgente }) {
  const { status, mensagens, pensando, erro, perguntar, limpar } = useDataAgent(
    props.dados,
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

  /**
   * Arrasto do botão flutuante.
   *
   * O robô fica sobre o mapa, e mapa é conteúdo: em Goiás ele calhava de
   * cair em cima do centro-oeste do estado. Em vez de escolher outro canto
   * fixo — que atrapalharia outra pessoa, em outra tela —, a posição passa a
   * ser do usuário, e é lembrada entre sessões.
   *
   * Distinguir arrastar de clicar importa: sem um limiar, todo arrasto
   * terminaria abrindo o painel. Seis pixels é o bastante para separar a
   * intenção sem exigir precisão de quem só quer clicar.
   */
  const LIMIAR_ARRASTO = 6;
  const CHAVE_POSICAO = "acquario:agente:posicao";

  const [posicao, setPosicao] = useState<{ x: number; y: number } | null>(() => {
    try {
      const salvo = localStorage.getItem(CHAVE_POSICAO);
      return salvo ? (JSON.parse(salvo) as { x: number; y: number }) : null;
    } catch {
      return null;
    }
  });
  const arrastoRef = useRef<{
    inicioX: number;
    inicioY: number;
    baseX: number;
    baseY: number;
    moveu: boolean;
  } | null>(null);
  const botaoRef = useRef<HTMLButtonElement | null>(null);

  const aoPressionar = (evento: React.PointerEvent<HTMLButtonElement>) => {
    const alvo = botaoRef.current;
    if (!alvo) return;
    const caixa = alvo.getBoundingClientRect();
    arrastoRef.current = {
      inicioX: evento.clientX,
      inicioY: evento.clientY,
      baseX: caixa.left,
      baseY: caixa.top,
      moveu: false,
    };
    alvo.setPointerCapture(evento.pointerId);
  };

  const aoMover = (evento: React.PointerEvent<HTMLButtonElement>) => {
    const arrasto = arrastoRef.current;
    if (!arrasto) return;
    const dx = evento.clientX - arrasto.inicioX;
    const dy = evento.clientY - arrasto.inicioY;
    if (!arrasto.moveu && Math.hypot(dx, dy) < LIMIAR_ARRASTO) return;
    arrasto.moveu = true;
    const tamanho = botaoRef.current?.offsetWidth ?? 52;
    // Preso à janela: um botão arrastado para fora não teria como voltar.
    setPosicao({
      x: Math.min(Math.max(arrasto.baseX + dx, 8), window.innerWidth - tamanho - 8),
      y: Math.min(Math.max(arrasto.baseY + dy, 8), window.innerHeight - tamanho - 8),
    });
  };

  const aoSoltar = (evento: React.PointerEvent<HTMLButtonElement>) => {
    const arrasto = arrastoRef.current;
    arrastoRef.current = null;
    botaoRef.current?.releasePointerCapture(evento.pointerId);
    if (!arrasto) return;
    if (!arrasto.moveu) {
      setAberto((atual) => !atual);
      return;
    }
    setPosicao((atual) => {
      if (atual) {
        try {
          localStorage.setItem(CHAVE_POSICAO, JSON.stringify(atual));
        } catch {
          // Sem persistência (aba anônima, storage cheio): a posição vale
          // para esta sessão e pronto. Não é motivo para quebrar nada.
        }
      }
      return atual;
    });
  };

  // Sem chave no servidor, o recurso nem aparece.
  if (status.carregando || !status.disponivel) return null;

  const enviar = () => {
    const texto = rascunho.trim();
    if (!texto || pensando) return;
    setRascunho("");
    void perguntar(texto);
  };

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
          {/* Sem título: só ações. O nome acessível fica no aria-label acima. */}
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

          <div className="agent-panel__body">
            {mensagens.length === 0 && (
              <div className="agent-empty">
                <p>
                  Pergunte sobre o eleitorado de {ESTADO.nome}: respondo só com os
                  dados públicos já carregados na plataforma (TSE e IBGE), e
                  cada número sai do mesmo cálculo que desenha o mapa.
                  Cadastros de apoiadores aparecem apenas agregados, em grupos
                  de cinco ou mais.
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

          <footer className="agent-panel__footer">
            <textarea
              ref={campo}
              value={rascunho}
              onChange={(evento) => setRascunho(evento.target.value)}
              onKeyDown={(evento) => {
                // Enter envia; Shift+Enter quebra linha.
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
        </section>
      )}
    </>
  );
}
