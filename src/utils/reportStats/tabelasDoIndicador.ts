/**
 * Tabelas do capítulo de cruzamento de um indicador: notas (estatística, critério e
 * ressalva), uma linha por município cruzado, quadrantes e atípicos do destaque.
 * Intervalo de confiança inexistente vira string vazia. Os quadrantes são os quatro grupos
 * das medianas dos dois eixos e o nome descreve o corte: nada de "oportunidade", "ameaça"
 * ou "prioridade", que seria decidir estratégia de campanha dentro da tabela.
 */
import type { CandidateContest } from "../../types/candidate/index.ts";
import { getOfficeLabel } from "../candidate.ts";
import { PEARSON_MIN_N } from "../candidateStats/index.ts";
import { formatDecimal, formatInteger, formatPercent } from "../electorate.ts";
import { formatAssociationCoefficient, type CorrelationInterval, type IndicatorAnalysis } from "../reportAnalysis/index.ts";
import type { ReportDataset } from "../reportDataset.ts";
import { columnFormatFromMetric, columnHeaderWithUnit, type ReportCell, type ReportTable } from "../reportModel/index.ts";

function textoIntervalo(intervalo: CorrelationInterval | null): string {
  if (!intervalo) return "";
  return (
    ` (IC ${Math.round(intervalo.nivel * 100)}%: de ` +
    `${formatAssociationCoefficient(intervalo.inferior)} a ` +
    `${formatAssociationCoefficient(intervalo.superior)})`
  );
}

function notasDoIndicador(
  item: IndicatorAnalysis,
  reportDataset: ReportDataset,
): string[] {
  const notas: string[] = [item.interpretacao];
  const { correlacao } = item;

  if (correlacao.amostraInsuficiente) {
    notas.push(
      `Correlação não calculada: ${formatInteger(correlacao.n)} municípios no cruzamento, abaixo do mínimo de ${PEARSON_MIN_N}. Com poucos pontos o coeficiente vira ruído de amostra pequena.`,
    );
  } else {
    const pearsonTexto =
      correlacao.pearson === null
        ? "Pearson indefinido: um dos eixos não varia entre os municípios."
        : `Pearson r = ${formatAssociationCoefficient(correlacao.pearson)}${textoIntervalo(correlacao.pearsonIntervalo)}`;
    const spearmanTexto =
      correlacao.spearman === null
        ? "Spearman indefinido: um dos eixos não varia entre os municípios."
        : `Spearman ρ = ${formatAssociationCoefficient(correlacao.spearman)}${textoIntervalo(correlacao.spearmanIntervalo)}`;
    notas.push(
      `${pearsonTexto} · ${spearmanTexto} · n = ${formatInteger(correlacao.n)} municípios${correlacao.logScale ? " · o eixo do indicador entra em log10, porque a distribuição é muito assimétrica" : ""}.`,
    );
    notas.push(item.classificacao.criterio);
  }

  if (item.grupos) {
    const [acima, abaixo] = item.grupos.grupos;
    const descreve = (grupo: (typeof item.grupos.grupos)[number]) =>
      `${grupo.label}: ${formatInteger(grupo.municipios)} municípios, mediana ${grupo.medianaPctValidos === null ? "—" : formatPercent(grupo.medianaPctValidos)}, média ${grupo.mediaPctValidos === null ? "—" : formatPercent(grupo.mediaPctValidos)}, desvio padrão ${grupo.desvioPadraoPctValidos === null ? "—" : formatDecimal(grupo.desvioPadraoPctValidos)} p.p., amplitude interquartil ${grupo.amplitudeInterquartilPctValidos === null ? "—" : formatDecimal(grupo.amplitudeInterquartilPctValidos)} p.p., eleitorado coberto ${grupo.eleitoradoCoberto === null ? "—" : formatInteger(grupo.eleitoradoCoberto)}`;
    notas.push(`${descreve(acima)}. ${descreve(abaixo)}.`);
    notas.push(
      `${item.grupos.criterio} Diferença entre as medianas dos grupos: ${item.grupos.diferencaMediana === null ? "—" : `${formatDecimal(item.grupos.diferencaMediana)} p.p.`}; entre as médias: ${item.grupos.diferencaMedia === null ? "—" : `${formatDecimal(item.grupos.diferencaMedia)} p.p.`}.`,
    );
  }

  if (item.quadrantes) {
    const contagem = item.quadrantes.quadrantes
      .map((quadrante) => `${quadrante.label} — ${formatInteger(quadrante.municipios)}`)
      .join("; ");
    notas.push(`Grupos por mediana dos dois eixos: ${contagem}.`);
  }

  if (item.atipicos.municipios.length > 0) {
    notas.push(
      `${formatInteger(item.atipicos.municipios.length)} municípios se afastam da tendência do conjunto. ${item.atipicos.criterio}`,
    );
  }

  const foraDoIndicador = correlacao.semPar;
  const foraSemDenominador = reportDataset.exclusoes.length;
  if (foraDoIndicador > 0 || foraSemDenominador > 0) {
    notas.push(
      `Ficaram fora deste cruzamento ${formatInteger(foraDoIndicador)} municípios sem valor do indicador e ${formatInteger(foraSemDenominador)} sem total de válidos apurado. Nenhum deles entra valendo zero.`,
    );
  }

  notas.push(`Denominador: ${item.indicator.denominator} Cálculo: ${item.indicator.method} Faixa esperada: ${item.indicator.expectedRange}`);
  notas.push(...item.ressalvas);
  return notas;
}

export function buildIndicatorTable(
  item: IndicatorAnalysis,
  contest: CandidateContest,
  reportDataset: ReportDataset,
): ReportTable {
  const metric = item.indicator.metric;
  const linhas = reportDataset.analiticos.filter(
    (municipio) => municipio.indicadores[item.indicator.id] !== null,
  );
  return {
    id: `cruzamento-${item.indicator.id}`,
    title: `Cruzamento ${metric.shortLabel}`.slice(0, 31),
    subtitle: `${contest.electionYear} · ${getOfficeLabel(contest)} · % dos válidos por município × ${metric.label}${item.destaque ? " · indicador em destaque" : ""}`,
    columns: [
      { header: "Município", format: "texto" },
      { header: "Código IBGE", format: "texto", pdfHidden: true },
      { header: "Votos", format: "inteiro" },
      { header: "% dos válidos", format: "percentual", decimals: 2 },
      {
        header: columnHeaderWithUnit(metric.label, metric.unit),
        ...columnFormatFromMetric(metric.valueFormat),
      },
    ],
    rows: linhas.map((municipio) => [
      municipio.nome,
      municipio.ibgeCode,
      municipio.votos,
      municipio.percentualValidos,
      municipio.indicadores[item.indicator.id],
    ]),
    notes: notasDoIndicador(item, reportDataset),
    source: {
      label: metric.sourceLabel,
      detail: `Indicador ${metric.sourceIndicatorId} · ano de referência ${metric.referenceYear}`,
      url: metric.sourceUrl,
    },
  };
}

export function buildQuadrantTable(
  item: IndicatorAnalysis,
  contest: CandidateContest,
): ReportTable | null {
  if (!item.quadrantes) return null;
  const metric = item.indicator.metric;
  const rows: ReportCell[][] = [];
  for (const quadrante of item.quadrantes.quadrantes) {
    for (const municipio of quadrante.exemplos) {
      rows.push([
        quadrante.label,
        quadrante.municipios,
        municipio.nome,
        municipio.votos,
        municipio.percentualValidos,
        municipio.valorIndicador,
      ]);
    }
  }
  const vazios = item.quadrantes.quadrantes.filter(
    (quadrante) => quadrante.municipios === 0,
  );
  const notes = [
    item.quadrantes.criterio,
    `Medianas do recorte: ${metric.label} em ${formatDecimal(item.quadrantes.medianaIndicador)} ${metric.unit} e percentual dos válidos em ${formatPercent(item.quadrantes.medianaPercentualValidos)}.`,
    "Os grupos são nomeados pelo corte que os define. A leitura do que fazer com cada grupo é de quem lê o relatório, não dele.",
    ...item.ressalvas,
  ];
  if (vazios.length > 0) {
    notes.push(
      `Sem nenhum município: ${vazios.map((quadrante) => quadrante.label).join("; ")}.`,
    );
  }
  return {
    id: `quadrantes-${item.indicator.id}`,
    title: `Grupos ${metric.shortLabel}`.slice(0, 31),
    subtitle: `${contest.electionYear} · ${getOfficeLabel(contest)} · grupos por mediana de ${metric.label} e do % dos válidos`,
    columns: [
      { header: "Grupo", format: "texto" },
      { header: "Municípios no grupo", format: "inteiro" },
      { header: "Município", format: "texto" },
      { header: "Votos", format: "inteiro" },
      { header: "% dos válidos", format: "percentual", decimals: 2 },
      {
        header: columnHeaderWithUnit(metric.label, metric.unit),
        ...columnFormatFromMetric(metric.valueFormat),
      },
    ],
    rows,
    notes,
    source: {
      label: metric.sourceLabel,
      detail: `Indicador ${metric.sourceIndicatorId} · ano de referência ${metric.referenceYear}`,
      url: metric.sourceUrl,
    },
  };
}

export function buildOutlierTable(
  item: IndicatorAnalysis,
  contest: CandidateContest,
): ReportTable | null {
  if (item.atipicos.municipios.length === 0) return null;
  const metric = item.indicator.metric;
  return {
    id: `atipicos-${item.indicator.id}`,
    title: `Atípicos ${metric.shortLabel}`.slice(0, 31),
    subtitle: `${contest.electionYear} · ${getOfficeLabel(contest)} · municípios distantes da tendência de ${metric.label}`,
    columns: [
      { header: "Município", format: "texto" },
      { header: "Código IBGE", format: "texto", pdfHidden: true },
      {
        header: columnHeaderWithUnit(metric.label, metric.unit),
        ...columnFormatFromMetric(metric.valueFormat),
      },
      { header: "% dos válidos apurado", format: "percentual", decimals: 2 },
      { header: "% descrito pela tendência", format: "percentual", decimals: 2 },
      { header: "Diferença (p.p.)", format: "decimal", decimals: 2 },
      { header: "Resíduo padronizado", format: "decimal", decimals: 2 },
      { header: "Sentido", format: "texto" },
    ],
    rows: item.atipicos.municipios.map((municipio) => [
      municipio.nome,
      municipio.ibgeCode,
      municipio.valorIndicador,
      municipio.percentualValidos,
      municipio.esperado,
      municipio.residuo,
      municipio.residuoPadronizado,
      municipio.sentido,
    ]),
    notes: [
      item.atipicos.criterio,
      "“Atípico” aqui significa apenas distância da tendência do conjunto; não é erro de apuração nem sinal de nada por si só.",
      ...item.ressalvas,
    ],
    source: {
      label: metric.sourceLabel,
      detail: `Indicador ${metric.sourceIndicatorId} · ano de referência ${metric.referenceYear}`,
      url: metric.sourceUrl,
    },
  };
}
