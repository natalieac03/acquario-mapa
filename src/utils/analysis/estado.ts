/**
 * Estado da análise territorial: padrão, saneamento do que volta do armazenamento e
 * alternância de faixas. Sempre sobra ao menos uma faixa ativa.
 */
import type { AnalysisBand, AnalysisMetricId, AnalysisState } from "../../types/analysis";
import { ANALYSIS_METRICS } from "./metricas.ts";

export const ALL_ANALYSIS_BANDS: AnalysisBand[] = [0, 1, 2, 3, 4];

const metricIds = new Set(ANALYSIS_METRICS.map((metric) => metric.id));

export function getDefaultAnalysisState(): AnalysisState {
  return {
    metricId: "electorate",
    activeBands: [...ALL_ANALYSIS_BANDS],
    sortDirection: "desc",
  };
}

export function sanitizeAnalysisState(value: unknown): AnalysisState {
  const fallback = getDefaultAnalysisState();
  if (!value || typeof value !== "object") return fallback;

  const candidate = value as Record<string, unknown>;
  const metricId =
    typeof candidate.metricId === "string" &&
    metricIds.has(candidate.metricId as AnalysisMetricId)
      ? (candidate.metricId as AnalysisMetricId)
      : fallback.metricId;
  const sortDirection =
    candidate.sortDirection === "asc" || candidate.sortDirection === "desc"
      ? candidate.sortDirection
      : fallback.sortDirection;
  const activeBands = Array.isArray(candidate.activeBands)
    ? Array.from(
        new Set(
          candidate.activeBands.filter(
            (band): band is AnalysisBand =>
              Number.isInteger(band) &&
              typeof band === "number" &&
              band >= 0 &&
              band <= 4,
          ),
        ),
      ).sort((a, b) => a - b)
    : [];

  return {
    metricId,
    sortDirection,
    activeBands:
      activeBands.length > 0 ? activeBands : [...ALL_ANALYSIS_BANDS],
  };
}

export function toggleAnalysisBand(
  activeBands: AnalysisBand[],
  band: AnalysisBand,
) {
  if (activeBands.includes(band)) {
    if (activeBands.length === 1) return activeBands;
    return activeBands.filter((candidate) => candidate !== band);
  }
  return [...activeBands, band].sort((a, b) => a - b);
}
