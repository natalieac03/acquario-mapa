/**
 * Faixas da análise: quatro cortes por quintil sobre os valores finitos, a faixa (0 a 4)
 * de um valor e o rótulo de cada intervalo; median() para as referências do painel.
 */
import type { AnalysisBand, AnalysisMetricId } from "../../types/analysis";
import { formatAnalysisMetricValue } from "./valores.ts";

export function calculateQuantileThresholds(values: number[]) {
  const sorted = values
    .filter(Number.isFinite)
    .slice()
    .sort((a, b) => a - b);
  if (sorted.length === 0) return [0, 0, 0, 0];

  return [1, 2, 3, 4].map((quintile) => {
    const index = Math.max(
      0,
      Math.min(sorted.length - 1, Math.ceil((sorted.length * quintile) / 5) - 1),
    );
    return sorted[index];
  });
}

export function getAnalysisBand(value: number, thresholds: number[]) {
  const band = thresholds.findIndex((threshold) => value <= threshold);
  return (band === -1 ? 4 : band) as AnalysisBand;
}

export function getAnalysisRangeLabel(
  metricId: AnalysisMetricId,
  thresholds: number[],
  band: AnalysisBand,
) {
  if (band === 0) {
    return `Até ${formatAnalysisMetricValue(metricId, thresholds[0] ?? 0)}`;
  }
  if (band === 4) {
    return `Acima de ${formatAnalysisMetricValue(metricId, thresholds[3] ?? 0)}`;
  }
  return `> ${formatAnalysisMetricValue(metricId, thresholds[band - 1] ?? 0)} até ${formatAnalysisMetricValue(metricId, thresholds[band] ?? 0)}`;
}

export function median(values: number[]) {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}
