/**
 * Tipos de oportunidade por REGRA: quase todos são comparação entre métricas já calculadas
 * (consolidação = lift alto e estável; recuperação = queda relevante; afinidade não
 * convertida = bloco forte e candidatura fraca), sem cluster nem regressão; a aba funciona
 * inteira mesmo que o gate reprove os perfis.
 * - Limiares em LIMIARES (escolhas), exibidos com o resultado; poucos válidos = aviso.
 * - Um território entra em todos os tipos que couberem; o principal segue PRIORIDADE: FATO
 *   histórico, depois RELAÇÃO entre métricas, por último similaridade (a mais frágil).
 * - avisoDeComparacao vem de fora: só a seleção (opportunityInputs.ts) sabe por que o par
 *   foi formado; entra em toda classificação que dependa de `anterior`.
 * - Texto por regra, sem LLM: descreve o TERRITÓRIO, nunca pessoas; nunca afirma causa;
 *   nomeia a eleição de referência. `motivo` (tela: sem nome, tipo e ressalva) e
 *   `explicacao` (exportação) leem as MESMAS razões. Âncoras por lift com volume mínimo,
 *   nunca "os N com mais votos" (descreveria tamanho, não afinidade).
 */
import type { ContestMetrics, TerritoryMetrics } from "../types/opportunity";

export type OpportunityTypeId =
  | "consolidacao"
  | "expansao"
  | "novaFronteira"
  | "recuperacao"
  | "afinidadeNaoConvertida"
  | "forcaPessoal"
  | "mobilizacao";

export type OpportunityType = {
  id: OpportunityTypeId;
  label: string;
  pergunta: string;
};

export const TIPOS: Record<OpportunityTypeId, OpportunityType> = {
  consolidacao: {
    id: "consolidacao",
    label: "Base consolidada",
    pergunta: "Onde o desempenho já é alto e se manteve entre eleições?",
  },
  expansao: {
    id: "expansao",
    label: "Expansão",
    pergunta: "Onde o desempenho é intermediário e a escala eleitoral é relevante?",
  },
  novaFronteira: {
    id: "novaFronteira",
    label: "Nova fronteira",
    pergunta: "Onde o perfil é compatível mas a votação ainda é baixa?",
  },
  recuperacao: {
    id: "recuperacao",
    label: "Recuperação",
    pergunta: "Onde já foi melhor e houve queda proporcional relevante?",
  },
  afinidadeNaoConvertida: {
    id: "afinidadeNaoConvertida",
    label: "Afinidade não convertida",
    pergunta: "Onde o partido vai bem e a candidatura fica abaixo do esperado no bloco?",
  },
  forcaPessoal: {
    id: "forcaPessoal",
    label: "Força pessoal",
    pergunta: "Onde a candidatura supera proporcionalmente o próprio partido?",
  },
  mobilizacao: {
    id: "mobilizacao",
    label: "Mobilização",
    pergunta: "Onde o perfil é compatível e o comparecimento fica abaixo da média?",
  },
};

export const LIMIARES = {
  liftAlto: 1.25,
  liftBaixo: 0.75,
  similaridadeAlta: 70,
  quedaRelevante: 0.2,
  estabilidade: 0.15,
  blocoForte: 0.3,
  blocoFraco: 0.15,
  minimoDeValidos: 200,
} as const;

export type TerritoryEvidence = {
  ibgeCode: string;
  nome: string;
  atual: TerritoryMetrics;
  anterior: TerritoryMetrics | null;
  similaridade: number | null;
  comparecimento: number | null;
  comparecimentoReferencia: number | null;
  avisoDeComparacao?: string | null;
};

export type OpportunityClassification = {
  ibgeCode: string;
  nome: string;
  tipos: OpportunityTypeId[];
  tipoPrincipal: OpportunityTypeId | null;
  explicacao: string;
  motivo: string;
  avisos: string[];
};

const PRIORIDADE: OpportunityTypeId[] = [
  "consolidacao",
  "recuperacao",
  "forcaPessoal",
  "afinidadeNaoConvertida",
  "expansao",
  "novaFronteira",
  "mobilizacao",
];

function formatarPercentual(valor: number): string {
  return `${(valor * 100).toFixed(1).replace(".", ",")}%`;
}

function formatarLift(valor: number): string {
  return valor.toFixed(2).replace(".", ",");
}

type Achados = { tipos: OpportunityTypeId[]; razoes: string[] };

function anotar(achados: Achados, tipo: OpportunityTypeId, razao: string) {
  achados.tipos.push(tipo);
  achados.razoes.push(razao);
}

function avisosDaEvidencia(evidencia: TerritoryEvidence): string[] {
  const { atual, anterior, similaridade } = evidencia;
  const avisos: string[] = [];
  if (atual.validos < LIMIARES.minimoDeValidos) {
    avisos.push(
      `Apenas ${atual.validos} votos válidos — abaixo do mínimo de ` +
        `${LIMIARES.minimoDeValidos} para classificação confiável.`,
    );
  }
  if (atual.lift === null) {
    avisos.push("Sem denominador apurado: não há taxa nem lift para este território.");
  }
  if (similaridade === null) {
    avisos.push("Similaridade indisponível: faltam variáveis para comparar o perfil.");
  }
  if (anterior === null) {
    avisos.push("Apenas uma eleição comparável — não há como avaliar tendência.");
  } else if (evidencia.avisoDeComparacao) {
    avisos.push(evidencia.avisoDeComparacao);
  }
  return avisos;
}

function porDesempenho(lift: number | null, liftAnterior: number | null, achados: Achados) {
  if (lift === null || liftAnterior === null) return;
  const variacao = liftAnterior > 0 ? (lift - liftAnterior) / liftAnterior : null;
  if (
    lift >= LIMIARES.liftAlto &&
    variacao !== null &&
    Math.abs(variacao) <= LIMIARES.estabilidade
  ) {
    anotar(
      achados,
      "consolidacao",
      `desempenho ${formatarLift(lift)}× a média e estável entre as duas eleições`,
    );
  }
  if (variacao !== null && variacao <= -LIMIARES.quedaRelevante) {
    anotar(
      achados,
      "recuperacao",
      `queda de ${formatarPercentual(Math.abs(variacao))} no lift em relação à eleição anterior`,
    );
  }
}

function porBloco(evidencia: TerritoryEvidence, achados: Achados) {
  const bloco = evidencia.atual.participacaoNoBloco;
  if (bloco === null) return;
  if (bloco >= LIMIARES.blocoForte) {
    anotar(achados, "forcaPessoal", `${formatarPercentual(bloco)} dos votos do bloco partidário no território`);
  } else if (bloco <= LIMIARES.blocoFraco && evidencia.atual.votos > 0) {
    anotar(
      achados,
      "afinidadeNaoConvertida",
      `o bloco tem votação no território, mas a candidatura fica com apenas ` +
        `${formatarPercentual(bloco)} dela`,
    );
  }
}

function porSimilaridade(evidencia: TerritoryEvidence, achados: Achados) {
  const { similaridade } = evidencia;
  const lift = evidencia.atual.lift;
  const compativel = similaridade !== null && similaridade >= LIMIARES.similaridadeAlta;
  if (compativel && lift !== null) {
    if (lift < LIMIARES.liftBaixo) {
      anotar(
        achados,
        "novaFronteira",
        `perfil ${similaridade.toFixed(0)}% compatível com as bases de referência, ` +
          `mas desempenho ${formatarLift(lift)}× a média`,
      );
    } else if (lift < LIMIARES.liftAlto) {
      anotar(
        achados,
        "expansao",
        `perfil ${similaridade.toFixed(0)}% compatível e desempenho intermediário ` +
          `(${formatarLift(lift)}× a média)`,
      );
    }
  }
  if (
    compativel &&
    evidencia.comparecimento !== null &&
    evidencia.comparecimentoReferencia !== null &&
    evidencia.comparecimento < evidencia.comparecimentoReferencia
  ) {
    anotar(
      achados,
      "mobilizacao",
      `comparecimento de ${formatarPercentual(evidencia.comparecimento)}, abaixo da ` +
        `referência de ${formatarPercentual(evidencia.comparecimentoReferencia)}`,
    );
  }
}

export function classifyTerritory(
  evidencia: TerritoryEvidence,
): OpportunityClassification {
  const avisos = avisosDaEvidencia(evidencia);
  const achados: Achados = { tipos: [], razoes: [] };
  porDesempenho(evidencia.atual.lift, evidencia.anterior?.lift ?? null, achados);
  porBloco(evidencia, achados);
  porSimilaridade(evidencia, achados);
  const { tipos, razoes } = achados;
  const tipoPrincipal =
    PRIORIDADE.find((tipo) => tipos.includes(tipo)) ?? null;

  return {
    ibgeCode: evidencia.ibgeCode,
    nome: evidencia.nome,
    tipos,
    tipoPrincipal,
    explicacao: montarExplicacao(evidencia, tipoPrincipal, razoes),
    motivo: montarMotivo(tipoPrincipal, razoes),
    avisos,
  };
}

function montarMotivo(
  tipoPrincipal: OpportunityTypeId | null,
  razoes: string[],
): string {
  if (tipoPrincipal === null || razoes.length === 0) return "";
  return `${razoes.join("; ")}.`;
}

function montarExplicacao(
  evidencia: TerritoryEvidence,
  tipoPrincipal: OpportunityTypeId | null,
  razoes: string[],
): string {
  if (tipoPrincipal === null) {
    return (
      `${evidencia.nome} não se enquadra em nenhum tipo de oportunidade com os ` +
      "limiares atuais. Isso não significa ausência de potencial: significa que " +
      "as métricas disponíveis não sustentam uma classificação."
    );
  }

  const tipo = TIPOS[tipoPrincipal];
  const partes = [
    `${evidencia.nome} — ${tipo.label}.`,
    razoes.length > 0
      ? `Foi classificado assim porque ${razoes.join("; ")}.`
      : "",
    evidencia.similaridade !== null
      ? `A compatibilidade de perfil (${evidencia.similaridade.toFixed(0)}%) é uma ` +
        "medida de semelhança entre características territoriais agregadas, não " +
        "uma previsão de comportamento de eleitores."
      : "",
  ];

  return partes.filter(Boolean).join(" ");
}

export function selectAnchors(
  metricas: ContestMetrics,
  opcoes: { liftMinimo?: number; minimoDeValidos?: number; limite?: number } = {},
): TerritoryMetrics[] {
  const liftMinimo = opcoes.liftMinimo ?? LIMIARES.liftAlto;
  const minimoDeValidos = opcoes.minimoDeValidos ?? LIMIARES.minimoDeValidos;

  return metricas.territorios
    .filter(
      (territorio) =>
        territorio.lift !== null &&
        territorio.lift >= liftMinimo &&
        territorio.validos >= minimoDeValidos,
    )
    .sort(
      (a, b) =>
        (b.lift ?? 0) - (a.lift ?? 0) ||
        b.votos - a.votos ||
        a.nome.localeCompare(b.nome, "pt-BR"),
    )
    .slice(0, opcoes.limite ?? 20);
}

export function groupByType(
  classificacoes: OpportunityClassification[],
): Map<OpportunityTypeId, OpportunityClassification[]> {
  const grupos = new Map<OpportunityTypeId, OpportunityClassification[]>();
  for (const tipo of PRIORIDADE) grupos.set(tipo, []);
  for (const classificacao of classificacoes) {
    for (const tipo of classificacao.tipos) {
      grupos.get(tipo)?.push(classificacao);
    }
  }
  return grupos;
}
