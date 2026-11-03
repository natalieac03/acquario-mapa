/** Monta os dados de exportação PNG da camada de análise territorial. */
import { ALL_ANALYSIS_BANDS, formatAnalysisMetricValue, getAnalysisRangeLabel } from "../analysis/index.ts";
import type { AnalysisModel } from "../../types/analysis";
import { ELECTORATE_COLORS } from "../electorate.ts";
import { buildBandStyleMap, missingLegendEntry, slugify } from "./estilo.ts";
import { MAP_EXPORT_ATTRIBUTION, type MapExportData, type MapExportLegendEntry } from "./geometria.ts";

export function buildAnalysisMapExport(model: AnalysisModel): MapExportData {
  const focusedIds = new Set(
    model.filteredItems.map((item) => item.municipality.ibgeCode),
  );
  const styleById = buildBandStyleMap(
    model.allItems.map((item) => ({
      id: item.municipality.ibgeCode,
      name: item.municipality.name,
      value: item.value,
      band: item.band,
      valueLabel: formatAnalysisMetricValue(model.metric.id, item.value),
      focused: focusedIds.has(item.municipality.ibgeCode),
    })),
    ELECTORATE_COLORS,
  );
  const legend: MapExportLegendEntry[] = [
    ...ALL_ANALYSIS_BANDS.map((band) => ({
      color: ELECTORATE_COLORS[band],
      label: getAnalysisRangeLabel(model.metric.id, model.thresholds, band),
      count: model.bandCounts[band] ?? 0,
    })),
    ...missingLegendEntry("Sem dado", model.missingMunicipalityCount),
  ];
  return {
    styleById,
    title: model.metric.label,
    subtitle: `${model.metric.sourceLabel} · ${model.metric.referenceYear} · faixas por quintis`,
    legend,
    attribution: MAP_EXPORT_ATTRIBUTION,
    filename: `analise-${slugify(model.metric.shortLabel)}-${model.metric.referenceYear}.png`,
  };
}
