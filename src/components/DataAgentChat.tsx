import { Bot, Loader2, Send, Trash2, X } from "lucide-react";
import { ESTADO } from "../config/estado.ts";
import { CANDIDATA, FLEXAO } from "../config/campanha.ts";
import { useEffect, useId, useMemo, useRef, useState } from "react";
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
   * O robô fica sobre o mapa, e mapa é conteúdo: num canto fixo ele calha de
   * cobrir justamente a região que interessa. Em vez de escolher outro canto —
   * que atrapalharia outra pessoa, em outra tela —, a posição é do usuário, e
   * é lembrada entre sessões.
   *
   * TODA conta aqui vive no espaço do offsetParent (`.map-container`), NUNCA no
   * do viewport. É a distinção que estava quebrada: `getBoundingClientRect()`,
   * `clientX/Y` e `window.innerHeight` medem a partir do topo da JANELA, mas
   * `left`/`top` inline são resolvidos a partir do topo do CONTAINER, que
   * começa 64px abaixo por causa do header. O botão pousava 64px abaixo de onde
   * era solto, e como cada novo arrasto relia a posição já deslocada, o erro se
   * somava: arrastar 25px para cima descia o botão 32px. Com o limite calculado
   * na régua errada, dava ainda para soltá-lo fora da tela — e a posição
   * inválida ia para o localStorage, deixando o robô invisível para sempre.
   *
   * Distinguir arrastar de clicar importa: sem um limiar, todo arrasto
   * terminaria abrindo o painel. Seis pixels é o bastante para separar a
   * intenção sem exigir precisão de quem só quer clicar.
   */
  const LIMIAR_ARRASTO = 6;
  const MARGEM = 8;
  const PASSO_TECLADO = 16;
  const PASSO_TECLADO_LARGO = 64;
  const CHAVE_POSICAO = "acquario:agente:posicao";

  const botaoRef = useRef<HTMLButtonElement | null>(null);
  const instrucoesId = useId();

  /**
   * Limites do arrasto, expressos no espaço do container — que é a régua em que
   * `left`/`top` são resolvidos.
   *
   * O limite é a INTERSEÇÃO de duas caixas, não só o container. Container maior
   * que a área visível não é hipótese de laboratório: acontece quando ele
   * transborda, e acontece no celular toda vez que a barra de URL some e volta
   * mudando o `innerHeight`. Preso só ao container, o botão podia pousar num
   * pedaço dele que ninguém enxerga — e, pior, essa posição ia para o
   * localStorage e voltava invisível na sessão seguinte.
   */
  const limites = () => {
    const alvo = botaoRef.current;
    const moldura = (alvo?.offsetParent as HTMLElement | null) ?? null;
    const largura = alvo?.offsetWidth ?? 52;
    const altura = alvo?.offsetHeight ?? 52;
    const caixa = moldura?.getBoundingClientRect();
    // Deslocamento do container dentro da janela (o header empurra o topo).
    const desvioX = caixa?.left ?? 0;
    const desvioY = caixa?.top ?? 0;

    const limiteContainerX = (moldura?.clientWidth ?? window.innerWidth) - largura - MARGEM;
    const limiteContainerY = (moldura?.clientHeight ?? window.innerHeight) - altura - MARGEM;
    // Os mesmos limites da janela, convertidos para a régua do container.
    const limiteJanelaX = window.innerWidth - desvioX - largura - MARGEM;
    const limiteJanelaY = window.innerHeight - desvioY - altura - MARGEM;

    const minX = Math.max(MARGEM, MARGEM - desvioX);
    const minY = Math.max(MARGEM, MARGEM - desvioY);
    return {
      minX,
      minY,
      maxX: Math.max(minX, Math.min(limiteContainerX, limiteJanelaX)),
      maxY: Math.max(minY, Math.min(limiteContainerY, limiteJanelaY)),
    };
  };

  const conter = (ponto: { x: number; y: number }) => {
    const { minX, minY, maxX, maxY } = limites();
    return {
      x: Math.min(Math.max(ponto.x, minX), maxX),
      y: Math.min(Math.max(ponto.y, minY), maxY),
    };
  };

  const [posicao, setPosicao] = useState<{ x: number; y: number } | null>(() => {
    try {
      const salvo = localStorage.getItem(CHAVE_POSICAO);
      if (!salvo) return null;
      const lido = JSON.parse(salvo) as { x: number; y: number };
      if (typeof lido?.x !== "number" || typeof lido?.y !== "number") return null;
      if (!Number.isFinite(lido.x) || !Number.isFinite(lido.y)) return null;
      return lido;
    } catch {
      return null;
    }
  });

  const guardar = (ponto: { x: number; y: number } | null) => {
    try {
      if (ponto) localStorage.setItem(CHAVE_POSICAO, JSON.stringify(ponto));
      else localStorage.removeItem(CHAVE_POSICAO);
    } catch {
      // Sem persistência (aba anônima, storage cheio): a posição vale para
      // esta sessão e pronto. Não é motivo para quebrar nada.
    }
  };

  /**
   * Reenquadra a posição sempre que a janela muda de tamanho — e uma vez na
   * montagem.
   *
   * As duas razões são diferentes e as duas importam. A do resize: uma posição
   * boa num monitor grande cai fora de um notebook. A da montagem: resgatar
   * quem já tem no localStorage um valor gravado pela versão com o bug, que
   * pode estar fora da tela. Sem isto, essas pessoas abririam o app e não
   * achariam o robô — e não teriam como trazê-lo de volta.
   */
  useEffect(() => {
    // O botão só existe depois que o status do agente chega. Enquanto ele não
    // existir não há régua para medir: `limites()` cairia no tamanho da JANELA,
    // que ignora os 64px do header, e o reenquadramento produziria justamente
    // uma posição fora da tela — o defeito que ele deveria corrigir.
    const alvo = botaoRef.current;
    if (!alvo) return;

    const reenquadrar = () =>
      setPosicao((atual) => {
        if (!atual) return atual;
        const contido = conter(atual);
        if (contido.x === atual.x && contido.y === atual.y) return atual;
        guardar(contido);
        return contido;
      });

    reenquadrar();
    window.addEventListener("resize", reenquadrar);

    /* Observar a CAIXA, e não só a janela: é o container que define o limite, e
       ele muda de tamanho por motivos que `resize` não anuncia — a folha de
       estilo chegando depois no desenvolvimento, ou o próprio layout assentando
       depois do primeiro quadro. */
    const moldura = alvo.offsetParent as HTMLElement | null;
    const observador =
      moldura && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => reenquadrar())
        : null;
    observador?.observe(moldura as HTMLElement);

    return () => {
      window.removeEventListener("resize", reenquadrar);
      observador?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.disponivel]);

  const arrastoRef = useRef<{
    inicioX: number;
    inicioY: number;
    baseX: number;
    baseY: number;
    moveu: boolean;
  } | null>(null);

  const aoPressionar = (evento: React.PointerEvent<HTMLButtonElement>) => {
    const alvo = botaoRef.current;
    if (!alvo) return;
    const caixa = alvo.getBoundingClientRect();
    const moldura = (alvo.offsetParent as HTMLElement | null)?.getBoundingClientRect();
    arrastoRef.current = {
      inicioX: evento.clientX,
      inicioY: evento.clientY,
      // Converte a posição de tela para a régua do container. É esta linha que
      // faltava.
      baseX: caixa.left - (moldura?.left ?? 0),
      baseY: caixa.top - (moldura?.top ?? 0),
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
    setPosicao(conter({ x: arrasto.baseX + dx, y: arrasto.baseY + dy }));
  };

  const aoSoltar = (evento: React.PointerEvent<HTMLButtonElement>) => {
    const arrasto = arrastoRef.current;
    arrastoRef.current = null;
    if (botaoRef.current?.hasPointerCapture(evento.pointerId)) {
      botaoRef.current.releasePointerCapture(evento.pointerId);
    }
    if (!arrasto) return;
    if (!arrasto.moveu) {
      setAberto((atual) => !atual);
      return;
    }
    setPosicao((atual) => {
      guardar(atual);
      return atual;
    });
  };

  /**
   * Cancelamento NÃO é clique. O navegador dispara `pointercancel` quando toma
   * o ponteiro para si (um gesto do sistema, por exemplo); tratar isso como
   * clique abriria o painel sozinho, que é exatamente o "arrastar virar clique
   * acidental" que se quer evitar.
   */
  const aoCancelar = (evento: React.PointerEvent<HTMLButtonElement>) => {
    const arrasto = arrastoRef.current;
    arrastoRef.current = null;
    if (botaoRef.current?.hasPointerCapture(evento.pointerId)) {
      botaoRef.current.releasePointerCapture(evento.pointerId);
    }
    if (arrasto?.moveu) setPosicao((atual) => (guardar(atual), atual));
  };

  /**
   * Alternativa por teclado: arrastar não é acessível.
   *
   * Com o botão em foco, as setas movem 16px (64px com Shift) e Home devolve ao
   * lugar de origem. Enter e Espaço seguem abrindo o painel — o navegador os
   * traduz em clique, e as setas não competem com isso.
   */
  const aoTeclarNoBotao = (evento: React.KeyboardEvent<HTMLButtonElement>) => {
    if (evento.key === "Home") {
      evento.preventDefault();
      setPosicao(null);
      guardar(null);
      return;
    }
    const passo = evento.shiftKey ? PASSO_TECLADO_LARGO : PASSO_TECLADO;
    const eixos: Record<string, [number, number]> = {
      ArrowLeft: [-passo, 0],
      ArrowRight: [passo, 0],
      ArrowUp: [0, -passo],
      ArrowDown: [0, passo],
    };
    const delta = eixos[evento.key];
    if (!delta) return;
    evento.preventDefault();
    const alvo = botaoRef.current;
    if (!alvo) return;
    // Sem posição própria ainda, o ponto de partida é onde o CSS o deixou —
    // convertido para a régua do container, como no arrasto.
    const caixa = alvo.getBoundingClientRect();
    const moldura = (alvo.offsetParent as HTMLElement | null)?.getBoundingClientRect();
    const base = posicao ?? {
      x: caixa.left - (moldura?.left ?? 0),
      y: caixa.top - (moldura?.top ?? 0),
    };
    const proxima = conter({ x: base.x + delta[0], y: base.y + delta[1] });
    setPosicao(proxima);
    guardar(proxima);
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
        onPointerCancel={aoCancelar}
        onKeyDown={aoTeclarNoBotao}
        aria-expanded={aberto}
        aria-controls="painel-agente"
        aria-describedby={instrucoesId}
        title="Perguntar sobre os dados · arraste, ou use as setas, para reposicionar"
      >
        {aberto ? <X size={22} aria-hidden /> : <Bot size={22} aria-hidden />}
        <span className="sr-only">
          {aberto ? "Fechar o agente de dados" : "Abrir o agente de dados"}
        </span>
      </button>

      {/*
        O modo de reposicionar precisa ser DITO, não adivinhado: arrastar não
        aparece para quem usa teclado, e sem esta descrição a alternativa
        existiria sem ninguém saber. Ligada ao botão por aria-describedby.
      */}
      <span id={instrucoesId} className="sr-only">
        Para reposicionar o botão, arraste-o ou, com ele em foco, use as setas
        do teclado. Shift com as setas move mais rápido, e a tecla Home devolve
        o botão ao lugar original.
      </span>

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
