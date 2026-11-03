/** Monta os dados de exportação PNG da camada do espectro ideológico. */
import { ALL_ANALYSIS_BANDS } from "../analysis/index.ts";
import type { SpectrumModel } from "../../types/spectrum";
import { formatSpectrumValue, getSpectrumBandLabel, getSpectrumContestLabel, getSpectrumMetricColors, getSpectrumRangeLabel, getSpectrumShiftBandLabel } from "../spectrum/index.ts";
import { buildBandStyleMap, missingLegendEntry, slugify } from "./estilo.ts";
import { MAP_EXPORT_ATTRIBUTION, type MapExportData, type MapExportLegendEntry } from "./geometria.ts";

export function buildSpectrumMapExport(model: SpectrumModel): MapExportData {
  const colors = getSpectrumMetricColors(model.metricId);
  const focusedIds = new Set(
    model.filteredItems.map((item) => item.municipality.ibgeCode),
  );
  const styleById = buildBandStyleMap(
    model.allItems.map((item) => ({
      id: item.municipality.ibgeCode,
      name: item.municipality.name,
      value: item.value,
      band: item.band,
      valueLabel:
        item.value === null
          ? "Sem índice"
          : formatSpectrumValue(model.metricId, item.value),
      focused: focusedIds.has(item.municipality.ibgeCode),
    })),
    colors,
  );
  const legend: MapExportLegendEntry[] = [
    ...ALL_ANALYSIS_BANDS.map((band) => {
      const range = getSpectrumRangeLabel(model.metricId, model.thresholds, band);
      const label =
        model.metricId === "index"
          ? `${getSpectrumBandLabel(band)} · ${range}`
          : model.metricId === "shift"
            ? `${getSpectrumShiftBandLabel(band)} · ${range}`
            : range;
      return {
        color: colors[band],
        label,
        count: model.bandCounts[band] ?? 0,
      };
    }),
    ...missingLegendEntry(
      model.metricId === "shift"
        ? "Sem índice em um dos pleitos"
        : "Sem índice neste pleito",
      model.missingMunicipalityCount,
    ),
  ];
  const contestLabel = getSpectrumContestLabel(model.contest);
  const comparisonContest =
    model.metricId === "shift" ? model.comparisonContest : null;
  const subtitle = comparisonContest
    ? `${getSpectrumContestLabel(comparisonContest)} → ${contestLabel} · ondas ${model.comparisonWave?.year ?? "?"}/${model.wave.year} do survey`
    : `${contestLabel} · onda ${model.wave.year} do survey`;
  const filename = comparisonContest
    ? `espectro-deslocamento-${comparisonContest.electionYear}-${model.contest.electionYear}-${slugify(model.contest.officeName)}-${model.contest.round}t.png`
    : `espectro-${model.contest.electionYear}-${slugify(model.contest.officeName)}-${model.contest.round}t.png`;
  return {
    styleById,
    title: `Espectro ideológico · ${model.metricLabel}`,
    subtitle,
    legend,
    attribution: MAP_EXPORT_ATTRIBUTION,
    filename,
  };
}
