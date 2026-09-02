import type { CandidateMunicipio } from "../types/candidate.ts";
import {
  type EstadoDesembolso,
  type ValorApi,
  paraNumero,
} from "./emendasBusca.ts";

/**
 * Panorama de emendas de uma candidatura: leitura do que o warehouse devolve.
 *
 * Módulo puro (nada de `auth/api`), pelo mesmo motivo do `emendasBusca.ts`: as
 * regras que importam nesta guia são regras de MÉTODO, e método se testa.
 *
 * Nada é somado aqui — os totais, o funil, a série e o rateio vêm prontos do
 * `/emendas/parlamentares/panorama`. O que este arquivo faz é derivar as três
 * leituras que dependem de decisão editorial, e cada uma carrega a decisão
 * junto:
 *
 * 1. **Concentração territorial** — quantos municípios concentram metade do
 *    destinado. É contagem sobre a lista já ordenada, não estatística nova.
 * 2. **Maturação da série** — um ano recente com pouco desembolso não é
 *    fracasso, é convênio que ainda não rodou. Sem essa marca, o gráfico por
 *    ano vira uma acusação contra os anos mais novos.
 * 3. **Cruzamento com o voto** — descritivo, nunca causal. Ver
 *    `cruzarComVotacao`.
 */

export type EstadoDoFunil = {
  estado_desembolso: EstadoDesembolso;
  registros: number;
  emendas: number;
  municipios: number;
  valor_destinado: ValorApi;
  valor_desembolsado_uniao: ValorApi;
};

export type AnoDoPanorama = {
  ano_emenda: number;
  registros: number;
  emendas: number;
  municipios: number;
  valor_destinado: ValorApi;
  valor_desembolsado_uniao: ValorApi;
};

export type MunicipioDoPanorama = {
  cod_municipio_ibge: string;
  municipio_proponente: string;
  registros: number;
  emendas: number;
  anos: number;
  primeiro_ano: number | null;
  ultimo_ano: number | null;
  valor_destinado: ValorApi;
  valor_desembolsado_uniao: ValorApi;
  destinado_municipal: ValorApi;
  desembolsado_municipal: ValorApi;
  registros_sem_convenio: number;
  registros_sem_desembolso: number;
};

export type AbrangenciaDoPanorama = {
  abrangencia_territorial: string;
  natureza_exemplo: string | null;
  registros: number;
  municipios: number;
  valor_destinado: ValorApi;
  valor_desembolsado_uniao: ValorApi;
};

export type SituacaoDoPanorama = {
  situacao: string;
  registros: number;
  emendas: number;
  valor_destinado: ValorApi;
};

export type LegislaturaDoPanorama = {
  primeiro_ano: number;
  ultimo_ano: number;
  autores: number;
  mediana: ValorApi;
  valor_destinado: ValorApi;
  posicao: number | null;
};

export type Panorama = {
  parlamentar: {
    nome: string | null;
    slug: string;
    tipo: string | null;
    partido: string | null;
  };
  janela: {
    ano_min: number;
    ano_max: number | null;
    primeiro_ano: number | null;
    ultimo_ano: number | null;
  };
  totais: {
    registros: number;
    emendas: number;
    propostas: number;
    municipios: number;
    valor_destinado: ValorApi;
    valor_desembolsado_uniao: ValorApi;
    registros_rateio_estimado: number;
  };
  funil: EstadoDoFunil[];
  taxas: {
    sobre_destinado_total: number | null;
    sobre_destinado_com_desembolso: number | null;
    destinado_com_desembolso: ValorApi;
    criterio_rateio: string;
  };
  por_ano: AnoDoPanorama[];
  municipios: MunicipioDoPanorama[];
  por_abrangencia: AbrangenciaDoPanorama[];
  recorte_municipal: {
    criterio: string;
    municipios: number;
    valor_destinado: ValorApi;
    valor_desembolsado_uniao: ValorApi;
    taxa: number | null;
    fora_do_recorte: AbrangenciaDoPanorama[];
  };
  situacao_proposta: SituacaoDoPanorama[];
  situacao_convenio: SituacaoDoPanorama[];
  pares: LegislaturaDoPanorama[];
};

// ---------------------------------------------------------------------------
// Concentração territorial
// ---------------------------------------------------------------------------

export type Concentracao = {
  municipios: number;
  paraMetade: number;
  para80: number;
  /** Fatia do destinado que está nos dez maiores. */
  fatiaDosDez: number | null;
};

/**
 * Quantos municípios concentram metade (e 80%) do destinado.
 *
 * A pergunta que isso responde para um mandato é "eu tenho base larga ou
 * profunda?" — e ela só faz sentido em contagem, não em índice. Um Gini de
 * 0,62 não diz nada a ninguém; "metade do dinheiro está em 25 dos 164
 * municípios" diz.
 *
 * A lista precisa vir ordenada por valor decrescente (é como o backend a
 * devolve). Municípios sem valor destinado não entram no denominador.
 */
export function calcularConcentracao(
  municipios: MunicipioDoPanorama[],
): Concentracao | null {
  const valores = municipios
    .map((item) => paraNumero(item.valor_destinado))
    .filter((valor): valor is number => valor !== null && valor > 0)
    .sort((a, b) => b - a);
  const total = valores.reduce((soma, valor) => soma + valor, 0);
  if (!total) return null;
  let acumulado = 0;
  let paraMetade = 0;
  let para80 = 0;
  for (const [indice, valor] of valores.entries()) {
    acumulado += valor;
    if (!paraMetade && acumulado >= total / 2) paraMetade = indice + 1;
    if (!para80 && acumulado >= total * 0.8) para80 = indice + 1;
  }
  const dezMaiores = valores.slice(0, 10).reduce((soma, valor) => soma + valor, 0);
  return {
    municipios: valores.length,
    paraMetade,
    para80,
    fatiaDosDez: dezMaiores / total,
  };
}

// ---------------------------------------------------------------------------
// Municípios sem desembolso — a lista acionável
// ---------------------------------------------------------------------------

/**
 * Municípios com valor destinado e NENHUM desembolso registrado.
 *
 * É a lista que um mandato liga para as prefeituras. Inclui os dois motivos
 * de ausência (proposta que não virou convênio e convênio parado) porque a
 * ação é a mesma — descobrir o que travou —, mas o motivo predominante vai
 * junto, porque a conversa é diferente.
 */
export type MunicipioParado = MunicipioDoPanorama & {
  motivo: "sem_convenio" | "sem_desembolso" | "misto";
};

export function municipiosSemDesembolso(
  municipios: MunicipioDoPanorama[],
): MunicipioParado[] {
  return municipios
    .filter((item) => paraNumero(item.valor_desembolsado_uniao) === null)
    .map((item) => ({
      ...item,
      motivo:
        item.registros_sem_convenio > 0 && item.registros_sem_desembolso > 0
          ? ("misto" as const)
          : item.registros_sem_convenio > 0
            ? ("sem_convenio" as const)
            : ("sem_desembolso" as const),
    }));
}

// ---------------------------------------------------------------------------
// Maturação da série
// ---------------------------------------------------------------------------

/**
 * Um ano é jovem demais para ser julgado pelo desembolso?
 *
 * Emenda vira proposta, proposta vira convênio, convênio desembolsa — e isso
 * leva anos. Na carga do RS, um autor com 16% de desembolso em 2021 e 76% em
 * 2016 não piorou: a diferença é maturação. Marcar os anos jovens é o que
 * impede o gráfico de virar uma acusação contra os mais recentes.
 *
 * O corte são os três últimos anos da série, e não uma data fixa: assim a
 * marca continua certa quando o warehouse for recarregado no ano que vem.
 */
export function anosImaturos(porAno: AnoDoPanorama[], janela = 3): Set<number> {
  const anos = porAno.map((item) => item.ano_emenda).sort((a, b) => b - a);
  return new Set(anos.slice(0, janela));
}

// ---------------------------------------------------------------------------
// Cruzamento com a votação
// ---------------------------------------------------------------------------

export type CruzamentoVoto = {
  ano: number;
  comEmenda: { municipios: number; medianaPercentual: number | null };
  semEmenda: { municipios: number; medianaPercentual: number | null };
  /** Municípios com emenda, ordenados pelo destinado. */
  pares: {
    ibge: string;
    nome: string;
    destinado: number;
    percentualValidos: number | null;
    votos: number;
  }[];
};

function mediana(valores: number[]): number | null {
  if (valores.length === 0) return null;
  const ordenados = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ordenados.length / 2);
  return ordenados.length % 2
    ? ordenados[meio]
    : (ordenados[meio - 1] + ordenados[meio]) / 2;
}

/**
 * Onde ele destinou × onde ele teve voto.
 *
 * **Isto é descritivo, e a tela precisa dizer isso em voz alta.** Três razões
 * pelas quais nenhuma seta de causa pode ser desenhada aqui:
 *
 * - as emendas cobrem 2010–2026 e a votação é uma foto de um ano só;
 * - a direção plausível é a inversa tanto quanto a direta — um mandato
 *   destina onde já tem base, e não só ganha base onde destinou;
 * - município sem emenda dele não é município "não atendido": pode ter sido
 *   atendido por emenda de bancada, de comissão ou de outro autor.
 *
 * O que o cruzamento serve para responder é mais modesto e mais útil: onde
 * ele destinou muito e vai mal, e onde vai bem sem ter destinado. As duas
 * listas são conversas de campanha.
 *
 * Municípios sem `percentualValidos` (denominador não apurado) ficam fora das
 * medianas — ausência não vira zero nem aqui.
 */
export function cruzarComVotacao(
  municipios: MunicipioDoPanorama[],
  votacao: Record<string, CandidateMunicipio>,
  ano: number,
): CruzamentoVoto {
  const comEmenda = new Map(
    municipios.map((item) => [item.cod_municipio_ibge, item]),
  );
  const percentuaisCom: number[] = [];
  const percentuaisSem: number[] = [];
  let municipiosCom = 0;
  let municipiosSem = 0;
  for (const [ibge, dados] of Object.entries(votacao)) {
    const temEmenda = comEmenda.has(ibge);
    if (temEmenda) municipiosCom += 1;
    else municipiosSem += 1;
    if (dados.percentualValidos === null) continue;
    (temEmenda ? percentuaisCom : percentuaisSem).push(dados.percentualValidos);
  }
  const pares = municipios
    .map((item) => {
      const voto = votacao[item.cod_municipio_ibge];
      const destinado = paraNumero(item.valor_destinado);
      if (!voto || destinado === null) return null;
      return {
        ibge: item.cod_municipio_ibge,
        nome: item.municipio_proponente,
        destinado,
        percentualValidos: voto.percentualValidos,
        votos: voto.votos,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => b.destinado - a.destinado);
  return {
    ano,
    comEmenda: {
      municipios: municipiosCom,
      medianaPercentual: mediana(percentuaisCom),
    },
    semEmenda: {
      municipios: municipiosSem,
      medianaPercentual: mediana(percentuaisSem),
    },
    pares,
  };
}

/**
 * Os municípios que mais receberam e estão abaixo da mediana de votação dele.
 *
 * É a leitura acionável do cruzamento — "destinei e não converti", ou
 * "destinei onde nunca fui forte". Sem afirmar causa: a tela só aponta onde
 * olhar.
 */
export function destinouMuitoFoiMal(
  cruzamento: CruzamentoVoto,
  quantos = 40,
): CruzamentoVoto["pares"] {
  const percentuais = cruzamento.pares
    .map((item) => item.percentualValidos)
    .filter((valor): valor is number => valor !== null);
  const corte = mediana(percentuais);
  if (corte === null) return [];
  return cruzamento.pares
    .slice(0, quantos)
    .filter(
      (item) => item.percentualValidos !== null && item.percentualValidos < corte,
    );
}

// ---------------------------------------------------------------------------
// Formatação
// ---------------------------------------------------------------------------

const PERCENTUAL = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  maximumFractionDigits: 1,
});

/**
 * "1 emenda" / "2 emendas". Existe porque "1 registros" passou pelo QA visual:
 * numa tela cuja moeda é a precisão, o plural errado mina a confiança no
 * número ao lado dele.
 */
export function contar(quantidade: number, singular: string, plural: string): string {
  const numero = new Intl.NumberFormat("pt-BR").format(quantidade);
  return `${numero} ${quantidade === 1 ? singular : plural}`;
}

/** Ausência de taxa é travessão, nunca 0% — não há denominador, não há taxa. */
export function percentual(valor: number | null | undefined): string {
  return valor === null || valor === undefined ? "—" : PERCENTUAL.format(valor);
}

/** Rótulo do estado no funil, na ordem em que a tela conta a história. */
export const ORDEM_DO_FUNIL: EstadoDesembolso[] = [
  "sem_convenio",
  "sem_desembolso",
  "com_desembolso",
];

export const TITULO_DO_FUNIL: Record<EstadoDesembolso, string> = {
  sem_convenio: "Nunca virou convênio",
  sem_desembolso: "Virou convênio, sem desembolso registrado",
  com_desembolso: "Chegou a ter desembolso",
};

export const EXPLICACAO_DO_FUNIL: Record<EstadoDesembolso, string> = {
  sem_convenio:
    "A emenda foi assinada e a proposta cadastrada, mas o convênio nunca " +
    "foi celebrado. Não há o que desembolsar — e isso não é a União ter " +
    "pago zero.",
  sem_desembolso:
    "O convênio existe e nenhum evento de desembolso foi registrado nesta " +
    "carga. Pode ser convênio novo, anulado ou parado.",
  com_desembolso:
    "Há desembolso registrado no convênio. O valor por emenda é a parte " +
    "dela na proposta, pelo critério de rateio declarado.",
};

/**
 * O caminho do dinheiro em três marcos: destinado → virou convênio →
 * desembolsado.
 *
 * O funil responde "onde parou"; este responde "quanto sobrou a cada porta".
 * São leituras diferentes do mesmo dado e as duas fazem falta: o funil mostra
 * que R$ 12,4 mi nunca viraram convênio, e o caminho mostra que, depois dessa
 * porta, restavam 85,6% do destinado — a conta que diz quanto de fato ainda
 * podia andar.
 *
 * Nada é somado além de agrupar os estados do funil que a fonte já entregou:
 * "virou convênio" é `sem_desembolso + com_desembolso`, que é a definição do
 * campo, não uma estimativa.
 *
 * A fatia é sempre sobre o DESTINADO, para as três etapas terem o mesmo
 * denominador. Sem destinado não há fatia — `null`, nunca 0%, porque 0% diria
 * que nada andou quando o que não existe é a base de comparação.
 */
export type EtapaDoCaminho = {
  chave: "destinado" | "com_convenio" | "desembolsado";
  rotulo: string;
  valor: number | null;
  /** Fração do destinado; `null` quando não há destinado no recorte. */
  fatia: number | null;
  explicacao: string;
};

export function caminhoDoDinheiro(panorama: Panorama): EtapaDoCaminho[] {
  const destinado = paraNumero(panorama.totais.valor_destinado);
  const desembolsado = paraNumero(panorama.totais.valor_desembolsado_uniao);
  const comConvenio = panorama.funil
    .filter((item) => item.estado_desembolso !== "sem_convenio")
    .reduce<number | null>((soma, item) => {
      const valor = paraNumero(item.valor_destinado);
      if (valor === null) return soma;
      return (soma ?? 0) + valor;
    }, null);

  const fatia = (valor: number | null) =>
    valor === null || destinado === null || destinado === 0 ? null : valor / destinado;

  return [
    {
      chave: "destinado",
      rotulo: "Destinado em emendas assinadas",
      valor: destinado,
      fatia: fatia(destinado),
      explicacao: "Tudo que foi assinado no recorte. É o denominador das duas etapas seguintes.",
    },
    {
      chave: "com_convenio",
      rotulo: "Virou convênio",
      valor: comConvenio,
      fatia: fatia(comConvenio),
      explicacao:
        "A parte cujo convênio foi celebrado — com ou sem desembolso ainda. O que fica " +
        "de fora aqui não é dinheiro mal pago: é dinheiro que nunca chegou a ter contrato.",
    },
    {
      chave: "desembolsado",
      rotulo: "Desembolsado pela União",
      valor: desembolsado,
      fatia: fatia(desembolsado),
      explicacao:
        "Saída do cofre federal nos convênios, rateada pela participação de cada emenda " +
        "na proposta. Não é pagamento na ponta nem obra entregue.",
    },
  ];
}
