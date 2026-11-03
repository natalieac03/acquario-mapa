/**
 * Tabela e relatório da camada de análise territorial; colunas e regra de ausência são as
 * do CSV do motor (ver base.ts).
 */
import type { AnalysisModel } from "../../types/analysis";
import { ESTADO } from "../../config/estado.ts";
import { type ReportColumn, type ReportDocument, type ReportImage, type ReportTable, columnFormatFromMetric, columnHeaderWithUnit, slugifyReport } from "../reportModel/index.ts";
import { formatDecimal, formatInteger, formatPercent } from "../electorate.ts";
import { getAnalysisRangeLabel } from "../analysis/index.ts";
import { base } from "./base.ts";

export function buildAnalysisTable(model: AnalysisModel): ReportTable {
  const { metric } = model;
  const columns: ReportColumn[] = [
    { header: "Posição", format: "numero" },
    { header: "Município", format: "texto" },
    { header: "Código IBGE", format: "texto", pdfHidden: true },
    { header: "Código TSE", format: "texto", pdfHidden: true },
    {
      header: columnHeaderWithUnit(metric.label, metric.unit),
      ...columnFormatFromMetric(metric.valueFormat),
    },
    { header: "Faixa (quintil)", format: "numero" },
    { header: "Intervalo da faixa", format: "texto" },
    { header: "Eleitorado 2026", format: "inteiro" },
  ];
  return {
    id: "analise",
    title: `Análise · ${metric.shortLabel}`,
    subtitle: `${metric.sourceLabel} · ano de referência ${metric.referenceYear} · faixas por quintis`,
    columns,
    rows: model.filteredItems.map((item) => [
      item.rank,
      item.municipality.name,
      item.municipality.ibgeCode,
      item.municipality.tseCode,
      item.value,
      item.band + 1,
      getAnalysisRangeLabel(metric.id, model.thresholds, item.band),
      item.municipality.electorate,
    ]),
    notes: [
      metric.description,
      "Quintis comparam somente municípios com dado no mesmo ano de referência. Municípios sem valor oficial ficam fora da tabela e são contados na capa — nunca entram com zero.",
      "Faixa e posição descrevem o indicador escolhido; não representam voto nem desempenho eleitoral.",
    ],
    source: {
      label: metric.sourceLabel,
      detail: `Indicador ${metric.sourceIndicatorId} · ano ${metric.referenceYear}`,
      url: metric.sourceUrl,
    },
  };
}

export function buildAnalysisReport(input: {
  model: AnalysisModel;
  municipalityCount: number;
  generatedAt: Date;
  images?: ReportImage[];
}): ReportDocument {
  const { model } = input;
  const doc = base({
    filenameBase: `relatorio-analise-${slugifyReport(model.metric.shortLabel)}-${model.metric.referenceYear}`,
    title: "Análise territorial",
    subtitle: model.metric.label,
    scope: `${ESTADO.nome} · ${formatInteger(model.filteredItems.length)} de ${formatInteger(model.allItems.length)} municípios em foco`,
    generatedAt: input.generatedAt,
    images: input.images,
  });
  return {
    ...doc,
    highlights: [
      {
        label: "Municípios em foco",
        value: `${formatInteger(model.filteredItems.length)} / ${formatInteger(model.allItems.length)}`,
        note: "faixas selecionadas na tela",
      },
      {
        label: "Eleitorado reunido",
        value: formatInteger(model.focusedElectorate),
        note: `${formatPercent(model.focusedElectoratePct)} do eleitorado ${ESTADO.de}`,
      },
      {
        label: "Mediana estadual",
        value: `${formatDecimal(model.median)} ${model.metric.unit}`.trim(),
        note: `${model.metric.shortLabel} · ${model.metric.referenceYear}`,
      },
      {
        label: "Sem dado oficial",
        value: formatInteger(model.missingMunicipalityCount),
        note: `de ${formatInteger(input.municipalityCount)} municípios — aparecem em cinza no mapa e fora da tabela`,
      },
    ],
    tables: [buildAnalysisTable(model)],
  };
}
