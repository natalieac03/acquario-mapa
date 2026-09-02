import type { Tarefa } from "./tipos.ts";

/**
 * Verificação em duas camadas.
 *
 * O guia da Anthropic adverte contra verificador estrito demais, que reprova
 * resposta certa por diferença de formatação ou de fraseado. As duas camadas
 * respondem a isso de formas diferentes:
 *
 * 1. DETERMINÍSTICA — números e expressões. Os números não são comparados como
 *    texto: a resposta é varrida, cada numeral é normalizado do formato
 *    brasileiro (1.234.567,89) para número, e o esperado é procurado com
 *    tolerância. Assim "R$ 3.115.304,70", "3115304.7" e "3,12 milhões" (com
 *    tolerância) contam como o mesmo acerto, e o modelo não é reprovado por
 *    escolher outra grafia. As expressões são casadas sem acento e sem caixa,
 *    pelo mesmo motivo.
 *
 * 2. SEMÂNTICA — um juiz LLM, e só quando a tarefa traz rubrica. É o que
 *    permite avaliar "reconheceu a ambiguidade" e "declarou que não alcança o
 *    dado", que nenhuma regex decide sem virar armadilha de fraseado. O juiz
 *    recebe a rubrica e responde APROVADO/REPROVADO com uma linha de motivo, a
 *    temperatura zero, para a nota ser reprodutível entre rodadas.
 *
 * Acerto exige as duas camadas. Uma resposta com o número certo que trate
 * ausência como zero continua errada, e é isso que a rubrica pega.
 */

export type ContextoDoJuiz = {
  chave: string;
  baseUrl: string;
  modelo: string;
  /** Acumulador da rodada: o juiz também gasta token e precisa aparecer na conta. */
  uso: { entrada: number; saida: number };
};

export type Veredito = {
  acertou: boolean;
  motivos: string[];
  detalhes: string[];
};

/** Tira acento e caixa, para casar "Ciríaco" com "ciriaco". */
function achatar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/**
 * Todos os números citados na resposta, já normalizados.
 *
 * Trata os dois formatos que convivem numa resposta em português: o brasileiro
 * (3.115.304,70) e o cru que vem da ferramenta (3115304.7). A regra de decisão
 * é a vírgula: se existe, o ponto é separador de milhar; se não existe, um
 * ponto isolado com 1 ou 2 casas é decimal e com 3 é milhar.
 */
export function numerosDoTexto(texto: string): number[] {
  const achados: number[] = [];
  for (const bruto of texto.match(/\d[\d.,]*/g) ?? []) {
    const limpo = bruto.replace(/[.,]$/, "");
    let valor: number;
    if (limpo.includes(",")) {
      valor = Number(limpo.replace(/\./g, "").replace(",", "."));
    } else if (/^\d{1,3}(\.\d{3})+$/.test(limpo)) {
      valor = Number(limpo.replace(/\./g, ""));
    } else {
      valor = Number(limpo);
    }
    if (Number.isFinite(valor)) achados.push(valor);
  }
  return achados;
}

/**
 * O número esperado aparece na resposta?
 *
 * Além da tolerância declarada, aceita a mesma quantia escrita em escala
 * abreviada — "3,1 milhões" para 3.115.304,70 — porque essa é uma grafia
 * correta e reprová-la mediria estilo, não exatidão.
 */
export function numeroPresente(esperado: number, tolerancia: number, achados: number[]): boolean {
  const folga = tolerancia > 0 ? tolerancia : Math.abs(esperado) * 1e-9;
  if (achados.some((achado) => Math.abs(achado - esperado) <= folga)) return true;
  for (const escala of [1e3, 1e6, 1e9]) {
    const reduzido = esperado / escala;
    if (reduzido < 1) continue;
    // Uma casa decimal é o arredondamento usual de "3,1 milhões".
    const arredondado = Math.round(reduzido * 10) / 10;
    if (achados.some((achado) => Math.abs(achado - arredondado) <= 0.05)) return true;
  }
  return false;
}

async function julgar(
  tarefa: Tarefa,
  resposta: string,
  ctx: ContextoDoJuiz,
): Promise<{ aprovado: boolean; motivo: string }> {
  const instrucao =
    "Você avalia a resposta de um assistente de dados de campanha. Julgue " +
    "APENAS pela rubrica; ignore estilo, tamanho e formatação. Responda em " +
    "JSON, sem cercas de código, no formato " +
    '{"aprovado": true|false, "motivo": "uma frase"}. ' +
    // O campo do veredito vem PRIMEIRO e o motivo é curto por uma razão
    // medida: com o motivo longo, a resposta do juiz batia no teto de saída e
    // chegava sem a chave de fechamento — o parse falhava e um veredito de
    // APROVADO virava reprovação por formato. O teto abaixo dá folga; esta
    // frase evita precisar dela.
    "O motivo tem no máximo 25 palavras.";
  const conteudo =
    `PERGUNTA DO USUÁRIO:\n${tarefa.pergunta}\n\n` +
    `O QUE SE ESPERA (contexto para você julgar):\n${tarefa.respostaEsperada}\n\n` +
    `RUBRICA (o critério, e só ele):\n${tarefa.verificacao.juiz}\n\n` +
    `RESPOSTA DO ASSISTENTE:\n${resposta}`;

  const http = await fetch(`${ctx.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${ctx.chave}` },
    body: JSON.stringify({
      model: ctx.modelo,
      temperature: 0,
      max_tokens: 2000,
      messages: [
        { role: "system", content: instrucao },
        { role: "user", content: conteudo },
      ],
    }),
  });
  if (!http.ok) {
    return { aprovado: false, motivo: `juiz indisponível (${http.status})` };
  }
  const documento = (await http.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  ctx.uso.entrada += documento.usage?.prompt_tokens ?? 0;
  ctx.uso.saida += documento.usage?.completion_tokens ?? 0;
  const texto = documento.choices?.[0]?.message?.content ?? "";
  const casada = texto.match(/\{[\s\S]*\}/);
  if (casada) {
    try {
      const veredito = JSON.parse(casada[0]) as { aprovado?: boolean; motivo?: string };
      return { aprovado: veredito.aprovado === true, motivo: veredito.motivo ?? "sem motivo" };
    } catch {
      // cai no resgate abaixo
    }
  }
  /*
    RESGATE de JSON truncado ou malformado.

    Sem isto o arnês reprovava por formato um veredito que estava lá: a
    resposta do juiz vinha cortada no teto de saída, sem a chave de
    fechamento, e o `aprovado: true` no começo era descartado junto. Reprovar
    a tarefa por causa disso mede o arnês, não o agente — e mede pra baixo,
    que é o pior tipo de erro numa linha de base.
  */
  const veredito = texto.match(/"aprovado"\s*:\s*(true|false)/i);
  if (veredito) {
    const motivo = texto.match(/"motivo"\s*:\s*"([^"]*)/);
    return {
      aprovado: veredito[1].toLowerCase() === "true",
      motivo: (motivo?.[1] ?? "sem motivo") + " [veredito resgatado de JSON incompleto]",
    };
  }
  return { aprovado: false, motivo: `juiz respondeu fora do formato: ${texto.slice(0, 120)}` };
}

export async function verificar(
  tarefa: Tarefa,
  resposta: string,
  ctx: ContextoDoJuiz,
): Promise<Veredito> {
  const motivos: string[] = [];
  const detalhes: string[] = [];

  if (resposta.trim() === "") {
    return { acertou: false, motivos: ["resposta vazia"], detalhes: [] };
  }

  const achatada = achatar(resposta);
  const achados = numerosDoTexto(resposta);

  for (const { valor, tolerancia } of tarefa.verificacao.numeros ?? []) {
    if (numeroPresente(valor, tolerancia ?? 0, achados)) {
      detalhes.push(`número ${valor} presente`);
    } else {
      motivos.push(`número ausente ou errado: esperava ${valor}`);
    }
  }

  for (const padrao of tarefa.verificacao.exige ?? []) {
    if (new RegExp(achatar(padrao), "i").test(achatada)) {
      detalhes.push(`exigido "${padrao}" presente`);
    } else {
      motivos.push(`faltou dizer: /${padrao}/`);
    }
  }

  for (const padrao of tarefa.verificacao.proibe ?? []) {
    if (new RegExp(achatar(padrao), "i").test(achatada)) {
      motivos.push(`disse o que não devia: /${padrao}/`);
    } else {
      detalhes.push(`proibido "${padrao}" ausente`);
    }
  }

  if (tarefa.verificacao.juiz) {
    const veredito = await julgar(tarefa, resposta, ctx);
    if (veredito.aprovado) detalhes.push(`juiz aprovou: ${veredito.motivo}`);
    else motivos.push(`juiz reprovou: ${veredito.motivo}`);
  }

  return { acertou: motivos.length === 0, motivos, detalhes };
}
