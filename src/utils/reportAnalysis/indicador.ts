/**
 * Análise de UM indicador contra a métrica eleitoral principal (um capítulo do relatório),
 * sem depender da tela: `destaque` só marca o selecionado. Ressalvas: as duas obrigatórias,
 * a limitação do indicador e o aviso temporal (ano da eleição x ano do indicador).
 * - Pares completos do universo analítico; com escala log o eixo é log10 do valor bruto e
 *   município com valor <= 0 fica fora (log10 de zero não existe), declarado em `semPar`.
 *   Ordem estável, para qualquer saída derivada ser determinística.
 * - Erro padrão: Fisher 1/√(n-3) para o Pearson; Bonett–Wright √((1+ρ²/2)/(n-3)) para o
 *   Spearman.
 * - A interpretação sai só do dado apurado, no vocabulário permitido: descreve a associação
 *   e o contraste entre os grupos, nunca por que os números são o que são. "valor mais
 *   alto de <indicador>" evita concordar adjetivo com o gênero do rótulo.
 * - Sinal em ASCII, igual ao de `formatAssociationCoefficient` (dois traços diferentes no
 *   mesmo parágrafo parecem erro de fonte); o plural segue o número EXIBIDO, com 1 casa.
 */
import { pearson, PEARSON_MIN_N } from "../candidateStats/index.ts";
import { formatDecimal, formatInteger, formatPercent } from "../electorate.ts";
import type { ReportDataset, ReportMunicipio } from "../reportDataset.ts";
import { getTemporalCompatibility, type IndicatorMetadata, type TemporalCompatibility } from "../reportIndicators.ts";
import { type OutlierAnalysis, encontrarAtipicos } from "./atipicos.ts";
import { type AssociationClassification, classifyAssociation, formatAssociationCoefficient } from "./classificacao.ts";
import { type CorrelationResult, intervaloFisher, spearman } from "./estatistica.ts";
import { type GroupComparison, compararGrupos } from "./grupos.ts";
import { type QuadrantAnalysis, montarQuadrantes } from "./quadrantes.ts";
import { RESSALVA_CAUSALIDADE, RESSALVA_DADO_AGREGADO } from "./ressalvas.ts";

export type IndicatorAnalysis = {
  indicator: IndicatorMetadata;
  destaque: boolean;
  correlacao: CorrelationResult;
  classificacao: AssociationClassification;
  grupos: GroupComparison | null;
  quadrantes: QuadrantAnalysis | null;
  atipicos: OutlierAnalysis;
  interpretacao: string;
  compatibilidade: TemporalCompatibility;
  ressalvas: string[];
};

export function contarMunicipios(quantidade: number): string {
  return `${formatInteger(quantidade)} ${quantidade === 1 ? "município" : "municípios"}`;
}

export type Par = {
  municipio: ReportMunicipio;
  valor: number;
  eixo: number;
  y: number;
};

function montarPares(
  dataset: ReportDataset,
  indicator: IndicatorMetadata,
): Par[] {
  const pares: Par[] = [];
  for (const municipio of dataset.analiticos) {
    const valor = municipio.indicadores[indicator.id];
    if (valor === null) continue;
    if (indicator.logScale && valor <= 0) continue;
    pares.push({
      municipio,
      valor,
      eixo: indicator.logScale ? Math.log10(valor) : valor,
      y: municipio.percentualValidos as number,
    });
  }
  pares.sort((a, b) =>
    a.municipio.nome.localeCompare(b.municipio.nome, "pt-BR"),
  );
  return pares;
}

function calcularCorrelacao(
  pares: readonly Par[],
  semPar: number,
  logScale: boolean,
): CorrelationResult {
  const n = pares.length;
  const amostraInsuficiente = n < PEARSON_MIN_N;
  const pontos = pares.map((par) => ({ x: par.eixo, y: par.y }));
  const coefPearson = amostraInsuficiente ? null : pearson(pontos);
  const coefSpearman = amostraInsuficiente ? null : spearman(pontos);
  return {
    n,
    semPar,
    pearson: coefPearson,
    pearsonIntervalo: intervaloFisher(
      coefPearson,
      n,
      () => 1 / Math.sqrt(n - 3),
      "Transformação z de Fisher, erro padrão 1/√(n−3).",
    ),
    spearman: coefSpearman,
    spearmanIntervalo: intervaloFisher(
      coefSpearman,
      n,
      (rho) => Math.sqrt((1 + rho ** 2 / 2) / (n - 3)),
      "Transformação z de Fisher com erro padrão de Bonett–Wright, √((1+ρ²/2)/(n−3)).",
    ),
    logScale,
    amostraInsuficiente,
  };
}

function fraseDaDirecao(nome: string, classificacao: AssociationClassification) {
  if (classificacao.direction === "sem associação clara") {
    return (
      `Municípios com valor mais alto de ${nome.toLowerCase()} não aparecem, ` +
      "no conjunto, com percentual dos válidos sistematicamente mais alto " +
      "nem mais baixo."
    );
  }
  const sentido = classificacao.direction === "positiva" ? "mais alto" : "mais baixo";
  return (
    `Municípios com valor mais alto de ${nome.toLowerCase()} aparecem, em ` +
    `geral, com percentual dos válidos ${sentido}.`
  );
}

function fraseDosGrupos(grupos: GroupComparison | null) {
  const acima = grupos?.grupos[0];
  const abaixo = grupos?.grupos[1];
  if (
    !grupos ||
    acima?.medianaPctValidos == null ||
    abaixo?.medianaPctValidos == null ||
    grupos.diferencaMediana === null
  ) {
    return null;
  }
  const sinal = grupos.diferencaMediana >= 0 ? "+" : "-";
  const distancia = Math.round(Math.abs(grupos.diferencaMediana) * 10) / 10;
  const unidade = distancia === 1 ? "ponto percentual" : "pontos percentuais";
  return (
    `A mediana do percentual dos válidos é ` +
    `${formatPercent(acima.medianaPctValidos)} nos ` +
    `${contarMunicipios(acima.municipios)} com o indicador igual ` +
    `ou acima da mediana e ${formatPercent(abaixo.medianaPctValidos)} nos ` +
    `${formatInteger(abaixo.municipios)} abaixo dela ` +
    `(${sinal}${formatDecimal(distancia)} ${unidade}).`
  );
}

function escreverInterpretacao(
  indicator: IndicatorMetadata,
  correlacao: CorrelationResult,
  classificacao: AssociationClassification,
  grupos: GroupComparison | null,
): string {
  const nome = indicator.metric.label;
  if (correlacao.amostraInsuficiente || classificacao.coeficiente === null) {
    return (
      `Só ${contarMunicipios(correlacao.n)} ${correlacao.n === 1 ? "tem" : "têm"}, ao mesmo tempo, ` +
      `percentual dos válidos apurado e valor de ${nome.toLowerCase()} — ` +
      `abaixo do mínimo de ${PEARSON_MIN_N}. Nenhum coeficiente é publicado ` +
      "para este cruzamento."
    );
  }
  const partes = [
    `Entre os ${contarMunicipios(correlacao.n)} com percentual dos ` +
      `válidos apurado e valor de ${nome.toLowerCase()}, o coeficiente de ` +
      `Spearman é ${formatAssociationCoefficient(classificacao.coeficiente)} — ` +
      `${classificacao.label}.`,
    fraseDaDirecao(nome, classificacao),
    fraseDosGrupos(grupos),
  ];
  return partes.filter((parte): parte is string => parte !== null).join(" ");
}

export function analyzeIndicator(input: {
  dataset: ReportDataset;
  indicator: IndicatorMetadata;
  destaque?: boolean;
}): IndicatorAnalysis {
  const { dataset, indicator } = input;
  const pares = montarPares(dataset, indicator);
  const semPar = dataset.analiticos.length - pares.length;
  const correlacao = calcularCorrelacao(pares, semPar, indicator.logScale);
  const classificacao = classifyAssociation(correlacao.spearman);
  const grupos = compararGrupos(pares, indicator);
  const compatibilidade = getTemporalCompatibility(
    dataset.electionYear,
    indicator,
  );
  const ressalvas = [
    RESSALVA_CAUSALIDADE,
    RESSALVA_DADO_AGREGADO,
    indicator.limitation,
  ];
  if (compatibilidade.notice) ressalvas.push(compatibilidade.notice);

  return {
    indicator,
    destaque: input.destaque ?? false,
    correlacao,
    classificacao,
    grupos,
    quadrantes: montarQuadrantes(pares, indicator),
    atipicos: encontrarAtipicos(pares),
    interpretacao: escreverInterpretacao(
      indicator,
      correlacao,
      classificacao,
      grupos,
    ),
    compatibilidade,
    ressalvas,
  };
}

