/**
 * Configuração da camada de locais: métricas, cores, faixas, bolhas e ids.
 * - Métrica (qualquer cargo), precedência aplicada só aqui: pleito da candidata
 *   escolhido vence; senão sigla em foco = percentual da sigla; sem sigla = índice 0–10.
 *   Os votos dela têm campo e pleitos próprios (`votes-*.json` agrega por partido).
 * - Percentual da sigla: rampa azul de um tom (magnitude, não polaridade; azul de
 *   nenhuma sigla). Votos dela: rampa do vermelho da campanha (#c1121f no meio).
 *   Ambas validadas como ordinais (`--ordinal`, skill de dataviz) nas superfícies
 *   claras: lightness monótona, ΔL ≥ 0,06, ponta clara ≥ 2:1, ΔE do cinza de
 *   ausente #788382 acima do alvo, também em protanopia e deuteranopia.
 * - Cortes fixos no índice (0–10) e no percentual (20/40/60/80): a mesma cor diz o
 *   mesmo entre mapas; voto absoluto não tem escala fixa e sai por quantil.
 * - Teto de 600 bolhas (sem ele o navegador trava): ficam as maiores por eleitorado e
 *   o excedente é informado; raio ∝ √eleitorado. `votes-{id}.json` usa id sem prefixo.
 */
import type { PollingMetric, PollingPlace, PollingViewMode } from "../../types/pollingPlaces";
import type { PartySpectrumRegistry, SpectrumSourceContest } from "../../types/spectrum";
import { calculateQuantileThresholds } from "../analysis/index.ts";
import { normalizeNeighborhoodKey } from "../registrations/index.ts";
import { getAbsoluteThresholds, SPECTRUM_COLORS } from "../spectrum/index.ts";

export const POLLING_VIEW_MODES: Array<{
  id: PollingViewMode;
  label: string;
  description: string;
}> = [
  {
    id: "places",
    label: "Locais de votação",
    description:
      "Uma bolha por local de votação, com área proporcional ao eleitorado do local.",
  },
  {
    id: "neighborhoods",
    label: "Bairros",
    description:
      "Uma bolha por bairro, somando os votos dos locais antes de calcular a medida. É agregação de locais, não polígono de bairro.",
  },
];

export function getPollingMetric(
  partyCode: string | null | undefined,
  candidateContestId?: string | null,
): PollingMetric {
  if (candidateContestId) return "votosCandidata";
  return partyCode ? "votoPartido" : "indice";
}

export const POLLING_METRICS: Array<{
  id: PollingMetric;
  label: string;
  description: string;
}> = [
  {
    id: "indice",
    label: "Índice ideológico",
    description:
      "Média ponderada 0–10 das notas dos partidos votados em cada unidade, na mesma régua da camada de espectro.",
  },
  {
    id: "votoPartido",
    label: "% de voto por sigla",
    description:
      "Quanto do voto apurado em cada unidade foi para uma sigla escolhida, numa escala fixa de 0 a 100%.",
  },
  {
    id: "votosCandidata",
    label: "Votos da candidata",
    description:
      "Os votos nominais da candidata em foco em cada local de votação, no pleito dela que for escolhido. Tem lista de pleitos própria: só as eleições que ela disputou com cadastro de locais publicado.",
  },
];

export const POLLING_SHARE_COLORS = [
  "#6da7ec",
  "#3987e5",
  "#256abf",
  "#184f95",
  "#0d366b",
] as const;

export const POLLING_SHARE_THRESHOLDS = [20, 40, 60, 80];

export const POLLING_CANDIDATE_COLORS = [
  "#ff8a81",
  "#f53d3d",
  "#c1121f",
  "#89000e",
  "#500004",
] as const;

export function getPollingMetricColors(metric: PollingMetric) {
  if (metric === "indice") return SPECTRUM_COLORS;
  if (metric === "votosCandidata") return POLLING_CANDIDATE_COLORS;
  return POLLING_SHARE_COLORS;
}

export function getPollingThresholds(
  metric: PollingMetric,
  registry: PartySpectrumRegistry,
  values: number[] = [],
) {
  if (metric === "indice") return getAbsoluteThresholds("index", registry);
  if (metric === "votosCandidata") return calculateQuantileThresholds(values);
  return [...POLLING_SHARE_THRESHOLDS];
}

export const POLLING_MAX_BUBBLES = 600;

export const POLLING_BUBBLE_MIN_RADIUS = 5;

export const POLLING_BUBBLE_MAX_RADIUS = 34;

export function getPollingBubbleRadius(
  electorate: number,
  maximumElectorate: number,
  minimumRadius = POLLING_BUBBLE_MIN_RADIUS,
  maximumRadius = POLLING_BUBBLE_MAX_RADIUS,
) {
  if (!Number.isFinite(electorate) || electorate <= 0) return minimumRadius;
  if (!Number.isFinite(maximumElectorate) || maximumElectorate <= 0) {
    return minimumRadius;
  }
  const ratio = Math.min(electorate / maximumElectorate, 1);
  return Math.max(minimumRadius, maximumRadius * Math.sqrt(ratio));
}

export function getPollingContestId(contest: SpectrumSourceContest) {
  const separator = contest.id.indexOf(":");
  return separator >= 0 ? contest.id.slice(separator + 1) : contest.id;
}

export function getPollingNeighborhoodKey(place: PollingPlace) {
  const raw = place.neighborhoodKey?.trim()
    ? place.neighborhoodKey
    : place.neighborhood;
  return normalizeNeighborhoodKey(raw ?? "");
}
