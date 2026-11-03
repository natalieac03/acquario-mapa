/**
 * Rótulos do espectro: valor formatado (deslocamento com sinal explícito, porque diverge
 * em torno de zero), intervalos e faixas, e a leitura em linguagem natural do índice e
 * do deslocamento ("moveu-se X pontos para a direita/esquerda entre A e B").
 */
import type { AnalysisBand } from "../../types/analysis";
import type { PartySpectrumRegistry, SpectrumMetricId } from "../../types/spectrum";
import { formatDecimal, formatPercent } from "../electorate.ts";
import { classifySpectrumBlock } from "./indice.ts";

export function formatSpectrumValue(metricId: SpectrumMetricId, value: number) {
  if (metricId === "index") return formatDecimal(value);
  if (metricId === "shift") {
    const sign = value > 0 ? "+" : "";
    return `${sign}${formatDecimal(value)} pts`;
  }
  return formatPercent(value);
}

export function getSpectrumRangeLabel(
  metricId: SpectrumMetricId,
  thresholds: number[],
  band: AnalysisBand,
) {
  const format = (value: number) => formatSpectrumValue(metricId, value);
  if (band === 0) return `Até ${format(thresholds[0] ?? 0)}`;
  if (band === 4) return `Acima de ${format(thresholds[3] ?? 0)}`;
  return `> ${format(thresholds[band - 1] ?? 0)} até ${format(thresholds[band] ?? 0)}`;
}

export function getSpectrumBandLabel(band: AnalysisBand) {
  return ["Mais à esquerda", "À esquerda", "Centro", "À direita", "Mais à direita"][band];
}

export function getSpectrumShiftBandLabel(band: AnalysisBand) {
  return [
    "Forte para a esquerda",
    "Para a esquerda",
    "Estável",
    "Para a direita",
    "Forte para a direita",
  ][band];
}

export function describeSpectrumShift(
  shift: number,
  comparisonLabel: string,
  currentLabel: string,
) {
  const magnitude = formatDecimal(Math.abs(shift));
  if (Math.abs(shift) < 0.05) {
    return `manteve o índice praticamente estável entre ${comparisonLabel} e ${currentLabel}`;
  }
  const direction = shift > 0 ? "direita" : "esquerda";
  return `moveu-se ${magnitude} pontos para a ${direction} entre ${comparisonLabel} e ${currentLabel}`;
}

export function describeSpectrumIndex(
  value: number,
  registry: PartySpectrumRegistry,
) {
  const block = classifySpectrumBlock(value, registry);
  if (block === "left") return "tende a votar em partidos mais à esquerda";
  if (block === "right") return "tende a votar em partidos mais à direita";
  return "distribui votos entre partidos de posições opostas, sem predominância clara";
}
