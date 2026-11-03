/** Monta os dados de exportação PNG da camada de histórico eleitoral. */
import { ALL_ANALYSIS_BANDS } from "../analysis/index.ts";
import { ELECTORATE_COLORS } from "../electorate.ts";
import type { ElectionModel } from "../../types/elections";
import { formatElectionMetricValue, getElectionRangeLabel } from "../elections/index.ts";
import { buildBandStyleMap, slugify } from "./estilo.ts";
import { MAP_EXPORT_ATTRIBUTION, type MapExportData, type MapExportLegendEntry } from "./geometria.ts";

export function buildElectionMapExport(model: ElectionModel): MapExportData {
  const focusedIds = new Set(
    model.filteredItems.map((item) => item.municipality.ibgeCode),
  );
  const styleById = buildBandStyleMap(
    model.allItems.map((item) => ({
      id: item.municipality.ibgeCode,
      name: item.municipality.name,
      value: item.value,
      band: item.band,
      valueLabel: formatElectionMetricValue(model.metricId, item.value),
      focused: focusedIds.has(item.municipality.ibgeCode),
    })),
    ELECTORATE_COLORS,
  );
  const legend: MapExportLegendEntry[] = ALL_ANALYSIS_BANDS.map((band) => ({
    color: ELECTORATE_COLORS[band],
    label: getElectionRangeLabel(model.metricId, model.thresholds, band),
    count: model.bandCounts[band] ?? 0,
  }));
  const contestLabel = `${model.contest.electionYear} · ${model.contest.officeName} · ${model.contest.round}º turno`;
  const subtitle =
    model.metricId === "swing" && model.comparisonCandidate
      ? `${contestLabel} vs ${model.comparisonContest.electionYear} · ${model.metricShortLabel}`
      : `${contestLabel} · ${model.metricShortLabel}`;
  return {
    styleById,
    title: model.candidate.party
      ? `${model.candidate.ballotName} (${model.candidate.party})`
      : model.candidate.ballotName,
    subtitle,
    legend,
    attribution: MAP_EXPORT_ATTRIBUTION,
    filename: `historico-${model.contest.electionYear}-${slugify(model.contest.officeName)}-${model.contest.round}t-${slugify(model.candidate.ballotName)}.png`,
  };
}
