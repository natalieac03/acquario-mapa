/**
 * Laço de tool calling do agente de perguntas.
 * - O modelo (no servidor, via relé /agent/chat) só escolhe QUAL consulta rodar;
 *   executarFerramenta calcula no navegador, com os motores do mapa, TODAS as
 *   ferramentas do turno. Nenhuma estatística vem do modelo: sobe como mensagem
 *   "tool" e volta apenas redigida. Rotas relativas à base, sempre por apiRequest
 *   (VITE_API_BASE_URL, cookie de sessão e X-CSRF-Token).
 * - O relé é sem estado: a conversa inteira sobe a cada requisição. O histórico
 *   enviado (com tool_calls) é diferente do exibido e fica em ref, sem re-render.
 *   Poda em MAXIMO_MENSAGENS_ENVIADAS mantendo os turnos recentes e descartando
 *   tool órfã no início: tool_call sem par faz o provedor recusar tudo.
 * - MAXIMO_RODADAS evita laço infinito; estourado, diz que não fechou a resposta.
 * - Resposta sem corpo útil (ex.: 502 do proxy) é traduzida por status para quem
 *   usa o chat. Agente indisponível não é erro de conversa: só esconde o botão.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, apiRequest } from "../auth/api";
import {
  criarContextoAgente,
  executarFerramenta,
  type EntradaContextoAgente,
} from "../utils/agent/index.ts";
import type { MensagemAgente, MensagemChat, StatusAgente } from "../types/agent";

const ROTA_STATUS = "/agent/status";
const ROTA_CHAT = "/agent/chat";

const MAXIMO_RODADAS = 6;

const MAXIMO_MENSAGENS_ENVIADAS = 24;

function podarHistorico(mensagens: MensagemAgente[]): MensagemAgente[] {
  if (mensagens.length <= MAXIMO_MENSAGENS_ENVIADAS) return mensagens;
  let inicio = mensagens.length - MAXIMO_MENSAGENS_ENVIADAS;
  while (inicio < mensagens.length && mensagens[inicio].role === "tool") {
    inicio += 1;
  }
  return mensagens.slice(inicio);
}

function textoDoErro(erro: unknown): string {
  if (erro instanceof ApiError) return mensagemPorStatus(erro);
  if (erro instanceof Error) return erro.message;
  return "Falha inesperada ao falar com o agente.";
}

function mensagemPorStatus(erro: ApiError): string {
  if (!erro.message.startsWith("A API respondeu com o status")) return erro.message;
  if (erro.status === 429) {
    return "Você fez muitas perguntas em pouco tempo. Espere alguns minutos.";
  }
  if (erro.status === 503) {
    return "O agente não está configurado neste servidor (falta a chave do OpenRouter).";
  }
  if (erro.status === 401 || erro.status === 403) {
    return "Sua sessão expirou. Entre novamente para usar o agente.";
  }
  return `O servidor respondeu ${erro.status}.`;
}

type Contexto = ReturnType<typeof criarContextoAgente>;

function useStatusDoAgente() {
  const [status, setStatus] = useState<StatusAgente>({ carregando: true });
  useEffect(() => {
    const controlador = new AbortController();
    apiRequest<{ enabled: boolean; model?: string }>(ROTA_STATUS, {
      signal: controlador.signal,
    })
      .then((corpo) => {
        setStatus({
          carregando: false,
          disponivel: corpo.enabled,
          modelo: corpo.model ?? null,
        });
      })
      .catch((causa: unknown) => {
        if (controlador.signal.aborted) return;
        setStatus({
          carregando: false,
          disponivel: false,
          modelo: null,
          motivo: textoDoErro(causa),
        });
      });
    return () => controlador.abort();
  }, []);
  return status;
}

function lerArgumentos(texto: string | undefined): unknown {
  try {
    return texto ? JSON.parse(texto) : {};
  } catch {
    return { __invalido: true };
  }
}

async function executarChamadas(
  chamadas: NonNullable<MensagemAgente["tool_calls"]>,
  contexto: Contexto,
  historico: { current: MensagemAgente[] },
  ferramentasUsadas: string[],
) {
  for (const chamada of chamadas) {
    const argumentos = lerArgumentos(chamada.function.arguments);
    const resultado = await executarFerramenta(
      chamada.function.name,
      argumentos,
      contexto,
    );
    if (!ferramentasUsadas.includes(chamada.function.name)) {
      ferramentasUsadas.push(chamada.function.name);
    }
    historico.current = [
      ...historico.current,
      {
        role: "tool",
        tool_call_id: chamada.id,
        content: JSON.stringify(resultado),
      },
    ];
  }
}

const SEM_RESPOSTA_FECHADA =
  "Consultei os dados várias vezes e não cheguei a uma resposta fechada. " +
  "Tente uma pergunta mais específica — por exemplo, citando o município e o pleito.";

async function conversar(
  historico: { current: MensagemAgente[] },
  contexto: Contexto,
  signal: AbortSignal,
): Promise<MensagemChat> {
  const ferramentasUsadas: string[] = [];
  for (let rodada = 0; rodada < MAXIMO_RODADAS; rodada += 1) {
    const corpo = await apiRequest<{
      message: MensagemAgente;
      finish_reason?: string | null;
    }>(ROTA_CHAT, {
      method: "POST",
      body: JSON.stringify({ messages: podarHistorico(historico.current) }),
      signal,
    });
    const mensagem = corpo.message;
    historico.current = [...historico.current, mensagem];

    const chamadas = mensagem.tool_calls ?? [];
    if (chamadas.length === 0) {
      const conteudo = (mensagem.content ?? "").trim();
      return {
        autor: "agente",
        texto:
          conteudo ||
          "O modelo respondeu vazio. Tente reformular a pergunta.",
        ferramentas: ferramentasUsadas,
      };
    }
    await executarChamadas(chamadas, contexto, historico, ferramentasUsadas);
  }
  return { autor: "agente", texto: SEM_RESPOSTA_FECHADA, ferramentas: ferramentasUsadas };
}

export function useDataAgent(entrada: EntradaContextoAgente) {
  const [mensagens, setMensagens] = useState<MensagemChat[]>([]);
  const [pensando, setPensando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const historico = useRef<MensagemAgente[]>([]);
  const emVoo = useRef<AbortController | null>(null);

  const contexto = useMemo(() => criarContextoAgente(entrada), [entrada]);
  const status = useStatusDoAgente();

  useEffect(() => () => emVoo.current?.abort(), []);

  const limpar = useCallback(() => {
    emVoo.current?.abort();
    emVoo.current = null;
    historico.current = [];
    setMensagens([]);
    setErro(null);
    setPensando(false);
  }, []);

  const perguntar = useCallback(
    async (pergunta: string) => {
      const texto = pergunta.trim();
      if (!texto || pensando) return;

      setErro(null);
      setPensando(true);
      setMensagens((atuais) => [
        ...atuais,
        { autor: "usuario", texto, ferramentas: [] },
      ]);
      historico.current = [...historico.current, { role: "user", content: texto }];

      const controlador = new AbortController();
      emVoo.current = controlador;
      try {
        const resposta = await conversar(historico, contexto, controlador.signal);
        setMensagens((atuais) => [...atuais, resposta]);
      } catch (causa: unknown) {
        if (controlador.signal.aborted) return;
        setErro(textoDoErro(causa));
      } finally {
        if (emVoo.current === controlador) emVoo.current = null;
        setPensando(false);
      }
    },
    [contexto, pensando],
  );

  return { status, mensagens, pensando, erro, perguntar, limpar };
}
