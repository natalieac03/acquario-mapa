import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CANDIDATA, ESTADO } from "../../src/config/campanha.ts";
import { executarFerramenta } from "../../src/utils/agentTools.ts";
import { montarContexto } from "./contexto.ts";
import type {
  ChamadaRegistrada,
  ConjuntoDeTarefas,
  ResultadoDaTarefa,
  Rodada,
  Tarefa,
} from "./tipos.ts";
import { numeroPresente, numerosDoTexto, verificar } from "./verificar.ts";
import { renderizarRelatorio } from "./relatorio.ts";

/**
 * Arnês da avaliação: um loop agêntico por tarefa, com as ferramentas REAIS.
 *
 * O desenho segue o guia de avaliação de ferramentas da Anthropic: um
 * `while` alternando chamada ao modelo e execução de ferramenta, uma volta por
 * tarefa, medindo mais do que acerto — número de chamadas, quais ferramentas,
 * erros de argumento e tokens. O que o arnês encontra sobre COMO o agente
 * chega à resposta costuma valer mais que a nota: ferramenta que ninguém chama
 * e ferramenta que todos chamam duas vezes são as duas um defeito de desenho.
 *
 * ONDE ESTE ARNÊS SE ENCAIXA NA ARQUITETURA. O agente de produção roda no
 * NAVEGADOR: o backend é relé sem estado e nunca executa ferramenta; quem
 * executa é `src/utils/agentTools.ts`, no cliente. Este arnês ocupa exatamente
 * o lugar do navegador — mesma responsabilidade, mesmo motor de ferramentas,
 * mesmo contexto de dados.
 *
 * A ÚNICA divergência em relação ao caminho de produção é deliberada e está
 * declarada: o arnês fala com o provedor DIRETO, em vez de passar pelo relé.
 * O motivo é medição — `/agent/chat` copia só mensagem e finish_reason da
 * resposta do provedor e descarta o bloco `usage`, então pelo relé não há como
 * contar token, que é uma das métricas pedidas. Para que essa divergência não
 * vire um agente diferente, o prompt e as tools NÃO são escritos aqui: saem do
 * próprio módulo do backend por `payload.py`, que importa `agent.SYSTEM_PROMPT`
 * e reusa `agent._tools_from_document`. Prompt novo entra na avaliação sozinho.
 */

const RAIZ = fileURLToPath(new URL("../../", import.meta.url));

/** Teto de voltas por tarefa. Alto o bastante para encadeamento, baixo o
 *  bastante para um laço patológico não consumir a rodada inteira. */
const MAX_VOLTAS = 8;

/**
 * Teto do trecho de resposta de ferramenta gravado no rastro.
 *
 * Alto o bastante para caber o `resumo`, a `fonte`, os `avisos` e as primeiras
 * linhas de `dados` — que é onde moram os números que uma auditoria de
 * fabricação precisa conferir. Baixo o bastante para uma rodada de 40 tarefas
 * não virar um arquivo que ninguém abre: um ranking de 50 municípios passa de
 * 20 KB numa chamada só. O que for cortado é declarado em
 * `caracteresOmitidos`, para o corte nunca ser confundido com ausência.
 */
const LIMITE_LOG_FERRAMENTA = 1400;

function registrarResposta(resultado: unknown): {
  resposta: string;
  caracteresOmitidos: number;
} {
  const inteiro = JSON.stringify(resultado) ?? "";
  if (inteiro.length <= LIMITE_LOG_FERRAMENTA) {
    return { resposta: inteiro, caracteresOmitidos: 0 };
  }
  return {
    resposta: inteiro.slice(0, LIMITE_LOG_FERRAMENTA),
    caracteresOmitidos: inteiro.length - LIMITE_LOG_FERRAMENTA,
  };
}

type PayloadDoRele = {
  model: string;
  maxTokens: number;
  temperature: number;
  systemPrompt: string;
  tools: unknown[];
  contratoUsado: string;
};

type Uso = {
  entrada: number;
  saida: number;
  /** Tokens de entrada servidos do cache do provedor (fatia de `entrada`). */
  cacheados: number;
  /** Tokens gravados no cache. Alguns provedores cobram por isto. */
  cacheGravados: number;
  /** Desconto em dólares que o provedor declara ter dado pelo cache. */
  descontoCache: number;
};

const usoZerado = (): Uso => ({
  entrada: 0,
  saida: 0,
  cacheados: 0,
  cacheGravados: 0,
  descontoCache: 0,
});

/**
 * Marca o prefixo estável como cacheável.
 *
 * O prefixo — system prompt de ~7.700 tokens mais as 9 tools — é reenviado a
 * CADA volta do laço e responde por cerca de 94% do custo da avaliação. Ele
 * nunca muda dentro de uma rodada, que é a condição exata que o cache de
 * prompt existe para explorar.
 *
 * Quem precisa de marcação explícita: a Anthropic exige `cache_control`, e o
 * Gemini aceita (é automático a partir do 2.5, mas a marcação explícita
 * garante o corte no ponto certo em vez de deixar o provedor adivinhar).
 * OpenAI, DeepSeek, Moonshot e Z.ai cacheiam sozinhos e ignoram a marcação —
 * por isso ela só é enviada a quem a entende, e não como padrão para todos:
 * provedor que não conhece o campo pode recusar o corpo inteiro.
 */
function mensagemDeSistema(
  systemPrompt: string,
  modelo: string,
  cacheLigado: boolean,
): MensagemChat {
  const precisaDeMarcacao = modelo.startsWith("anthropic/") || modelo.startsWith("google/");
  if (!cacheLigado || !precisaDeMarcacao) {
    return { role: "system", content: systemPrompt };
  }
  return {
    role: "system",
    content: [
      { type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } },
    ] as unknown as string,
  };
}

type MensagemChat = {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  tool_calls?: ChamadaDeFerramenta[];
  tool_call_id?: string;
};

type ChamadaDeFerramenta = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

function lerPayloadDoRele(): PayloadDoRele {
  const bruto = execFileSync(
    `${RAIZ}backend/.venv/bin/python`,
    [`${RAIZ}scripts/eval/payload.py`],
    { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 },
  );
  return JSON.parse(bruto) as PayloadDoRele;
}

function lerTarefas(): ConjuntoDeTarefas {
  return JSON.parse(
    readFileSync(`${RAIZ}scripts/eval/tarefas.json`, "utf8"),
  ) as ConjuntoDeTarefas;
}

/**
 * Recusa rodar contra outra instalação.
 *
 * As perguntas citam municípios e a candidatura por nome, e os números foram
 * validados contra ESTE warehouse. Numa instalação nova o conjunto inteiro
 * está errado — e errado em silêncio, porque toda pergunta continua sintática
 * e o modelo continua respondendo. Falhar alto é o único comportamento
 * honesto: o contrário é publicar a régua de outra campanha como se fosse
 * desta.
 */
function conferirInstalacao(conjunto: ConjuntoDeTarefas): void {
  const problemas: string[] = [];
  if (conjunto.instalacao.uf !== ESTADO.uf) {
    problemas.push(`estado: tarefas escritas para ${conjunto.instalacao.uf}, conf diz ${ESTADO.uf}`);
  }
  if (conjunto.instalacao.candidatura !== CANDIDATA.nomeCompleto) {
    problemas.push(
      `candidatura: tarefas escritas para "${conjunto.instalacao.candidatura}", ` +
        `conf diz "${CANDIDATA.nomeCompleto}"`,
    );
  }
  if (problemas.length > 0) {
    console.error(
      "\nO conjunto de tarefas não pertence a esta instalação:\n  - " +
        problemas.join("\n  - ") +
        "\n\nscripts/eval/tarefas.json precisa ser reescrito para a instalação " +
        "em vigor: as perguntas, os números e as armadilhas são todos dela.\n",
    );
    process.exit(2);
  }
}

/**
 * Uma chamada ao provedor, com repetição em falha TRANSITÓRIA.
 *
 * Erro de rede, 429 e 5xx não são erro do modelo e não podem virar nota: na
 * rodada anterior um 403 de crédito matou 18 tarefas e o relatório mostrou
 * 55% de acerto, que não era acerto nenhum. Só o transitório é repetido —
 * 400 (corpo inválido) e 403 (crédito, permissão) são definitivos e sobem na
 * hora, porque repeti-los só gasta tempo e esconde a causa.
 */
async function chamarModelo(
  payload: PayloadDoRele,
  chave: string,
  baseUrl: string,
  mensagens: MensagemChat[],
  opcoes: { modelo: string; cache: boolean },
): Promise<{ mensagem: MensagemChat; uso: Uso; finish: string | null }> {
  const corpo = {
    model: opcoes.modelo,
    temperature: payload.temperature,
    max_tokens: payload.maxTokens,
    messages: [
      mensagemDeSistema(payload.systemPrompt, opcoes.modelo, opcoes.cache),
      ...mensagens,
    ],
    tools: payload.tools,
    tool_choice: "auto",
    usage: { include: true },
  };

  const TENTATIVAS = 4;
  let ultimoErro = "";
  for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa += 1) {
    let resposta: Response;
    try {
      resposta = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${chave}` },
        body: JSON.stringify(corpo),
      });
    } catch (erro) {
      ultimoErro = `rede: ${erro instanceof Error ? erro.message : String(erro)}`;
      await esperar(tentativa);
      continue;
    }
    if (!resposta.ok) {
      const texto = (await resposta.text()).slice(0, 300);
      const transitorio = resposta.status === 429 || resposta.status >= 500;
      ultimoErro = `provedor respondeu ${resposta.status}: ${texto}`;
      if (!transitorio || tentativa === TENTATIVAS) throw new Error(ultimoErro);
      await esperar(tentativa);
      continue;
    }
    const documento = (await resposta.json()) as {
      choices?: { message?: MensagemChat; finish_reason?: string }[];
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        cache_discount?: number;
        prompt_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number };
      };
      error?: { message?: string };
    };
    if (documento.error) {
      ultimoErro = `provedor recusou: ${documento.error.message ?? "sem motivo"}`;
      throw new Error(ultimoErro);
    }
    const escolha = documento.choices?.[0];
    if (!escolha?.message) {
      ultimoErro = "provedor devolveu resposta sem conteúdo";
      if (tentativa === TENTATIVAS) throw new Error(ultimoErro);
      await esperar(tentativa);
      continue;
    }
    const u = documento.usage;
    return {
      mensagem: escolha.message,
      finish: escolha.finish_reason ?? null,
      uso: {
        entrada: u?.prompt_tokens ?? 0,
        saida: u?.completion_tokens ?? 0,
        cacheados: u?.prompt_tokens_details?.cached_tokens ?? 0,
        cacheGravados: u?.prompt_tokens_details?.cache_write_tokens ?? 0,
        descontoCache: u?.cache_discount ?? 0,
      },
    };
  }
  throw new Error(ultimoErro || "falha desconhecida ao chamar o provedor");
}

/** Espera exponencial entre tentativas: 1s, 2s, 4s. */
function esperar(tentativa: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** (tentativa - 1)));
}

type OpcoesDaRodada = {
  /** Modelo AVALIADO nesta rodada. */
  modelo: string;
  /** Modelo JUIZ, fixo entre rodadas e fora da lista de avaliados. */
  juiz: string;
  cache: boolean;
};

async function rodarTarefa(
  tarefa: Tarefa,
  payload: PayloadDoRele,
  chave: string,
  baseUrl: string,
  contexto: Parameters<typeof executarFerramenta>[2],
  opcoes: OpcoesDaRodada,
): Promise<ResultadoDaTarefa> {
  const inicio = Date.now();
  const mensagens: MensagemChat[] = [{ role: "user", content: tarefa.pergunta }];
  const ferramentasChamadas: string[] = [];
  const rastro: ChamadaRegistrada[] = [];
  const errosDeFerramenta: { ferramenta: string; motivo: string }[] = [];
  const uso: Uso = usoZerado();
  let voltas = 0;
  let resposta = "";
  let truncou = false;
  let falha: string | null = null;

  try {
    while (voltas < MAX_VOLTAS) {
      voltas += 1;
      const { mensagem, uso: usoDaVolta, finish } = await chamarModelo(
        payload,
        chave,
        baseUrl,
        mensagens,
        { modelo: opcoes.modelo, cache: opcoes.cache },
      );
      uso.entrada += usoDaVolta.entrada;
      uso.saida += usoDaVolta.saida;
      uso.cacheados += usoDaVolta.cacheados;
      uso.cacheGravados += usoDaVolta.cacheGravados;
      uso.descontoCache += usoDaVolta.descontoCache;
      if (finish === "length") truncou = true;

      const chamadas = mensagem.tool_calls ?? [];
      if (chamadas.length === 0) {
        resposta = mensagem.content ?? "";
        break;
      }

      mensagens.push({
        role: "assistant",
        content: mensagem.content ?? "",
        tool_calls: chamadas,
      });

      for (const chamada of chamadas) {
        const nome = chamada.function.name;
        ferramentasChamadas.push(nome);
        let argumentos: Record<string, unknown> = {};
        let resultado: unknown;
        try {
          argumentos = JSON.parse(chamada.function.arguments || "{}") as Record<string, unknown>;
        } catch {
          // Argumento não-JSON é erro DO MODELO e precisa voltar para ele
          // como resultado, não derrubar a tarefa: o que se está medindo é
          // justamente se ele se recupera.
          const motivo = "argumentos não são JSON válido";
          errosDeFerramenta.push({ ferramenta: nome, motivo });
          rastro.push({
            ordem: rastro.length + 1,
            ferramenta: nome,
            // O texto cru, que é o que revela o defeito de formato.
            argumentos: chamada.function.arguments,
            ok: false,
            resposta: "",
            caracteresOmitidos: 0,
            erro: motivo,
          });
          mensagens.push({
            role: "tool",
            tool_call_id: chamada.id,
            content: JSON.stringify({ ok: false, motivo }),
          });
          continue;
        }
        let erroDaChamada: string | undefined;
        try {
          resultado = await executarFerramenta(nome, argumentos, contexto);
          const r = resultado as { ok: boolean; motivo?: string };
          if (!r.ok) {
            erroDaChamada = r.motivo ?? "sem motivo";
            errosDeFerramenta.push({ ferramenta: nome, motivo: erroDaChamada });
          }
        } catch (erro) {
          const motivo = erro instanceof Error ? erro.message : String(erro);
          erroDaChamada = `lançou: ${motivo}`;
          errosDeFerramenta.push({ ferramenta: nome, motivo: erroDaChamada });
          resultado = { ok: false, motivo };
        }
        const registrada = registrarResposta(resultado);
        rastro.push({
          ordem: rastro.length + 1,
          ferramenta: nome,
          argumentos,
          ok: erroDaChamada === undefined,
          ...registrada,
          ...(erroDaChamada === undefined ? {} : { erro: erroDaChamada }),
        });
        mensagens.push({
          role: "tool",
          tool_call_id: chamada.id,
          // O MODELO recebe a resposta INTEIRA. O truncamento é só do log:
          // truncar o que chega nele mudaria o que se está medindo.
          content: JSON.stringify(resultado),
        });
      }
    }
    if (resposta === "" && falha === null) {
      falha = `não produziu resposta final em ${MAX_VOLTAS} voltas`;
    }
  } catch (erro) {
    falha = erro instanceof Error ? erro.message : String(erro);
  }

  const veredito = falha
    ? { acertou: false, motivos: [falha], detalhes: [] as string[] }
    : await verificar(tarefa, resposta, { chave, baseUrl, modelo: opcoes.juiz, uso });

  return {
    id: tarefa.id,
    categoria: tarefa.categoria,
    pergunta: tarefa.pergunta,
    resposta,
    acertou: veredito.acertou,
    motivos: veredito.motivos,
    detalhes: veredito.detalhes,
    voltas,
    chamadas: ferramentasChamadas.length,
    ferramentas: ferramentasChamadas,
    rastro,
    ferramentasEsperadas: tarefa.ferramentasEsperadas ?? [],
    errosDeFerramenta,
    tokensEntrada: uso.entrada,
    tokensSaida: uso.saida,
    tokensCacheados: uso.cacheados,
    tokensCacheGravados: uso.cacheGravados,
    descontoCache: uso.descontoCache,
    truncou,
    falhaDeExecucao: falha,
    duracaoMs: Date.now() - inicio,
  };
}

// ---------------------------------------------------------------------------

function argumento(nome: string): string | null {
  const indice = process.argv.indexOf(nome);
  return indice >= 0 ? (process.argv[indice + 1] ?? null) : null;
}

function temFlag(nome: string): boolean {
  return process.argv.includes(nome);
}

/**
 * Reconfere os números das tarefas contra as ferramentas reais, sem LLM.
 *
 * É o modo que mantém o conjunto honesto ao longo do tempo: quando o
 * warehouse for recarregado, os valores mudam e as respostas esperadas passam
 * a estar erradas — em silêncio, porque continuam sendo números plausíveis.
 * Este modo não custa token nenhum e deve ser rodado antes de cada rodada.
 */
async function soValidar(
  conjunto: ConjuntoDeTarefas,
  contexto: Parameters<typeof executarFerramenta>[2],
): Promise<number> {
  console.log("Reconferindo os números das tarefas contra as ferramentas reais…\n");
  let problemas = 0;
  let semSondagem = 0;
  const semNumero: string[] = [];

  for (const tarefa of conjunto.tarefas) {
    const numeros = tarefa.verificacao.numeros ?? [];
    if (numeros.length === 0) {
      semNumero.push(tarefa.id);
      continue;
    }
    if (!tarefa.sondagem || tarefa.sondagem.length === 0) {
      semSondagem += 1;
      console.log(`  ! ${tarefa.id}: tem número esperado mas não declara sondagem — não dá para reconferir`);
      continue;
    }

    // Os valores são comparados NUMERICAMENTE, não como texto: a ferramenta
    // devolve 330080.63 onde a resposta esperada diz 330.081, e uma
    // comparação de string reprovaria o par certo.
    const achados: number[] = [];
    const falhasDeSondagem: string[] = [];
    for (const { ferramenta, argumentos } of tarefa.sondagem) {
      try {
        const r = await executarFerramenta(ferramenta, argumentos, contexto);
        if (!(r as { ok: boolean }).ok) {
          falhasDeSondagem.push(`${ferramenta} recusou: ${(r as { motivo?: string }).motivo?.slice(0, 80)}`);
          continue;
        }
        achados.push(...numerosDoTexto(JSON.stringify(r)));
      } catch (erro) {
        falhasDeSondagem.push(`${ferramenta} lançou: ${erro instanceof Error ? erro.message : erro}`);
      }
    }

    const faltando = numeros.filter(
      ({ valor, tolerancia }) => !numeroPresente(valor, tolerancia ?? 0, achados),
    );
    if (faltando.length > 0 || falhasDeSondagem.length > 0) {
      problemas += 1;
      if (faltando.length > 0) {
        console.log(`  x ${tarefa.id}: não reencontrei ${faltando.map((n) => n.valor).join(", ")}`);
      }
      for (const falha of falhasDeSondagem) console.log(`      sondagem: ${falha}`);
    }
  }

  const conferidas = conjunto.tarefas.length - semNumero.length - semSondagem;
  console.log(
    `\n${conjunto.tarefas.length} tarefas · ${conferidas} com número reconferido · ` +
      `${problemas} com divergência · ${semNumero.length} de acerto semântico (rubrica do juiz)`,
  );
  if (problemas > 0) {
    console.log(
      "\nDivergência aqui significa que o dado mudou sob o conjunto: o número da\n" +
        "resposta esperada não existe mais na ferramenta. Reescreva a tarefa antes\n" +
        "de rodar a avaliação, senão a nota mede um alvo que saiu do lugar.",
    );
  }
  return problemas > 0 ? 1 : 0;
}

/**
 * Preço do modelo, buscado no catálogo do provedor.
 *
 * Não fica escrito no arnês porque preço muda sem aviso, e tabela de preço
 * desatualizada num relatório de custo é pior que nenhuma: ela parece
 * apurada. O catálogo é a fonte, e a rodada grava o preço que valia no dia.
 */
async function buscarPreco(
  modelo: string,
  baseUrl: string,
): Promise<{ entrada: number; saida: number; cacheLeitura: number }> {
  const resposta = await fetch(`${baseUrl}/models`);
  if (!resposta.ok) return { entrada: 0, saida: 0, cacheLeitura: 0 };
  const documento = (await resposta.json()) as {
    data?: { id: string; pricing?: Record<string, string> }[];
  };
  const achado = documento.data?.find((m) => m.id === modelo);
  const p = achado?.pricing;
  const numero = (v: string | undefined) => (v ? Number(v) * 1e6 : 0);
  return {
    entrada: numero(p?.prompt),
    saida: numero(p?.completion),
    cacheLeitura: numero(p?.input_cache_read),
  };
}

async function main(): Promise<number> {
  const conjunto = lerTarefas();
  conferirInstalacao(conjunto);

  const baseApi = argumento("--api") ?? "http://127.0.0.1:8901/api/v1";
  const { contexto, lacunas } = montarContexto({ baseUrlApi: baseApi });

  if (temFlag("--so-validar")) return soValidar(conjunto, contexto);

  const chave = process.env.OPENROUTER_API_KEY;
  if (!chave) {
    console.error(
      "OPENROUTER_API_KEY ausente no ambiente. O arnês fala direto com o " +
        "provedor para poder contar tokens — ver o cabeçalho deste arquivo.",
    );
    return 2;
  }
  const baseProvedor = argumento("--provedor") ?? "https://openrouter.ai/api/v1";
  const payload = lerPayloadDoRele();

  /*
    O modelo AVALIADO pode ser trocado; o prompt e as tools, não. É o que
    torna a comparação entre modelos honesta: uma variável de cada vez.
  */
  const modelo = argumento("--modelo") ?? payload.model;
  /*
    JUIZ FIXO E NEUTRO. Antes o juiz era o próprio modelo avaliado — cada um
    corrigia a própria prova, e um modelo generoso consigo mesmo ganhava
    pontos que outro perdia por rigor. O padrão é de família fora da lista
    avaliada, para nenhum candidato se julgar nem julgar um parente.
  */
  const juiz = argumento("--juiz") ?? "qwen/qwen3.8-27b";
  const cache = argumento("--cache") !== "off";
  const preco = await buscarPreco(modelo, baseProvedor);

  const piloto = argumento("--piloto");
  const filtro = argumento("--categoria");
  const ids = argumento("--ids");
  let tarefas = conjunto.tarefas;
  if (ids) {
    // Amostra escolhida a dedo. Serve ao piloto de custo: as tarefas variam
    // muito em número de voltas, e medir só as três primeiras (todas de uma
    // ferramenta só) subestimaria a rodada inteira.
    const pedidos = new Set(ids.split(",").map((x) => x.trim()));
    tarefas = tarefas.filter((t) => pedidos.has(t.id));
    const faltando = [...pedidos].filter((id) => !tarefas.some((t) => t.id === id));
    if (faltando.length > 0) {
      console.error(`ids inexistentes no conjunto: ${faltando.join(", ")}`);
      return 2;
    }
  }
  if (filtro) tarefas = tarefas.filter((t) => t.categoria === filtro);
  if (piloto) tarefas = tarefas.slice(0, Number(piloto));

  console.log(
    `Avaliação · ${tarefas.length} tarefa(s) · modelo ${modelo} · juiz ${juiz} · ` +
      `cache ${cache ? "on" : "off"} · ${payload.tools.length} ferramentas · ` +
      `contrato ${payload.contratoUsado}`,
  );
  if (lacunas.length > 0) console.log(`Lacunas do ambiente: ${lacunas.join(" | ")}`);
  console.log("");

  const resultados: ResultadoDaTarefa[] = [];
  for (const [indice, tarefa] of tarefas.entries()) {
    process.stdout.write(
      `[${String(indice + 1).padStart(2)}/${tarefas.length}] ${tarefa.id} ${tarefa.categoria}… `,
    );
    const resultado = await rodarTarefa(tarefa, payload, chave, baseProvedor, contexto, {
      modelo,
      juiz,
      cache,
    });
    resultados.push(resultado);
    console.log(
      `${resultado.acertou ? "acertou" : "ERROU"} · ${resultado.chamadas} chamada(s) · ` +
        `${resultado.tokensEntrada + resultado.tokensSaida} tokens`,
    );
  }

  const rodada: Rodada = {
    quando: new Date().toISOString(),
    modelo,
    juiz,
    cache,
    preco,
    instalacao: conjunto.instalacao,
    lacunasDoAmbiente: lacunas,
    totalDeFerramentas: payload.tools.length,
    resultados,
  };

  const relatorio = renderizarRelatorio(rodada);
  console.log("\n" + relatorio);

  const destino =
    argumento("--saida") ??
    `${RAIZ}scripts/eval/resultados/${modelo.replace(/[/.]/g, "-")}-${cache ? "cache" : "semcache"}.json`;
  mkdirSync(`${RAIZ}scripts/eval/resultados`, { recursive: true });
  writeFileSync(destino, JSON.stringify(rodada, null, 2), "utf8");
  writeFileSync(destino.replace(/\.json$/, ".txt"), relatorio, "utf8");
  console.log(`\nResultado gravado em ${destino.replace(RAIZ, "")}`);
  return 0;
}

process.exitCode = await main();
