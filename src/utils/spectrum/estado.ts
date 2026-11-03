/**
 * Estado da camada do espectro: padrão e saneamento do que volta do armazenamento.
 * O pleito de comparação precisa existir na lista e nunca pode ser o próprio pleito
 * analisado; estado salvo sem o campo cai em null.
 */
import { ALL_ANALYSIS_BANDS } from "../analysis/index.ts";
import type { AnalysisBand } from "../../types/analysis";
import type { SpectrumMetricId, SpectrumSourceContest, SpectrumState } from "../../types/spectrum";
import { SPECTRUM_METRICS } from "./constantes.ts";

export function getDefaultSpectrumState(
  contests: SpectrumSourceContest[],
): SpectrumState {
  return {
    contestId: contests[0]?.id ?? "",
    metricId: "index",
    comparisonContestId: null,
    bandMode: "absolute",
    activeBands: [...ALL_ANALYSIS_BANDS],
    sortDirection: "desc",
  };
}

export function sanitizeSpectrumState(
  value: unknown,
  contests: SpectrumSourceContest[],
): SpectrumState {
  const fallback = getDefaultSpectrumState(contests);
  if (!value || typeof value !== "object") return fallback;
  const raw = value as Record<string, unknown>;
  const contest =
    typeof raw.contestId === "string"
      ? contests.find((item) => item.id === raw.contestId)
      : undefined;
  const metricId = SPECTRUM_METRICS.some((metric) => metric.id === raw.metricId)
    ? (raw.metricId as SpectrumMetricId)
    : fallback.metricId;
  const contestId = contest?.id ?? fallback.contestId;
  const comparisonCandidate =
    typeof raw.comparisonContestId === "string"
      ? contests.find((item) => item.id === raw.comparisonContestId)
      : undefined;
  const comparisonContestId =
    comparisonCandidate && comparisonCandidate.id !== contestId
      ? comparisonCandidate.id
      : null;
  const activeBands = Array.isArray(raw.activeBands)
    ? Array.from(
        new Set(
          raw.activeBands.filter(
            (band): band is AnalysisBand =>
              typeof band === "number" &&
              Number.isInteger(band) &&
              band >= 0 &&
              band <= 4,
          ),
        ),
      ).sort((a, b) => a - b)
    : [];
  return {
    contestId,
    metricId,
    comparisonContestId,
    bandMode: raw.bandMode === "quantile" ? "quantile" : "absolute",
    activeBands: activeBands.length ? activeBands : [...ALL_ANALYSIS_BANDS],
    sortDirection: raw.sortDirection === "asc" ? "asc" : "desc",
  };
}
