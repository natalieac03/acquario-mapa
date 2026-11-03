/**
 * Modelo do espectro: índice 0-10 por município, blocos, deslocamento entre pleitos,
 * faixas (quantil ou absolutas), ranking e totais do estado (somados na ordem da lista).
 * - Faixas absolutas do índice ancoradas nos limiares de bloco do registro; métricas
 *   percentuais em escala fixa 0-100; deslocamento com limiares fixos e simétricos (a
 *   central, −0,25 a +0,25 ponto, lê como estabilidade).
 * - Município cujos votos caíram todos em siglas sem nota na onda fica null, nunca zero.
 * - Deslocamento em pontos (positivo = direita); sem índice em QUALQUER dos dois pleitos
 *   fica null (cinza, fora de ranking e quintis). Sem pleito de comparação a métrica
 *   efetiva cai para o índice; a validade da comparação vem de sanitizeSpectrumState.
 * - ATENÇÃO metodológica: cada pleito usa a onda do survey do seu ano. Comparar ONDAS
 *   DIFERENTES (ex.: 2018 vs 2022) mistura duas réguas (parte do deslocamento é
 *   reavaliação dos partidos, não eleitorado); não é bloqueado, o painel avisa.
 */
import { ALL_ANALYSIS_BANDS, calculateQuantileThresholds, getAnalysisBand } from "../analysis/index.ts";
import type { MunicipalityProfile } from "../../types/electorate";
import type { PartySpectrumRegistry, SpectrumBlock, SpectrumMetricId, SpectrumModel, SpectrumMunicipalityItem, SpectrumSourceContest, SpectrumState, SpectrumUnscoredParty } from "../../types/spectrum";
import { SPECTRUM_METRICS, SPECTRUM_SHIFT_THRESHOLDS, emptyBlocks } from "./constantes.ts";
import { sanitizeSpectrumState } from "./estado.ts";
import { resolvePartyScore, type PartySpectrumIndex } from "./indice.ts";

export function getAbsoluteThresholds(
  metricId: SpectrumMetricId,
  registry: PartySpectrumRegistry,
) {
  if (metricId === "shift") return [...SPECTRUM_SHIFT_THRESHOLDS];
  if (metricId !== "index") return [20, 40, 60, 80];
  const { leftMaximum, rightMinimum } = registry.metadata.blockThresholds;
  const { minimum, maximum } = registry.metadata.scale;
  const lower = minimum + (leftMaximum - minimum) / 2;
  const upper = rightMinimum + (maximum - rightMinimum) / 2;
  return [lower, leftMaximum, rightMinimum, upper];
}

function getMetricValue(
  metricId: SpectrumMetricId,
  item: {
    index: number | null;
    shift: number | null;
    blockSharePct: Record<SpectrumBlock, number>;
    coveragePct: number;
  },
): number | null {
  switch (metricId) {
    case "shift":
      return item.shift;
    case "left":
      return item.index === null ? null : item.blockSharePct.left;
    case "center":
      return item.index === null ? null : item.blockSharePct.center;
    case "right":
      return item.index === null ? null : item.blockSharePct.right;
    case "coverage":
      return item.coveragePct;
    case "index":
    default:
      return item.index;
  }
}

export function computeContestIndices(
  contest: SpectrumSourceContest,
  index: PartySpectrumIndex,
): { byMunicipality: Map<string, number | null>; stateIndex: number | null } {
  const byMunicipality = new Map<string, number | null>();
  let stateScoredVotes = 0;
  let stateWeightedSum = 0;
  for (const [ibgeCode, byParty] of Object.entries(contest.municipalities)) {
    let scoredVotes = 0;
    let weightedSum = 0;
    for (const [party, votes] of Object.entries(byParty)) {
      if (!Number.isFinite(votes) || votes <= 0) continue;
      const resolved = resolvePartyScore(index, party, contest.waveYear);
      if (!resolved) continue;
      scoredVotes += votes;
      weightedSum += votes * resolved.score;
    }
    byMunicipality.set(
      ibgeCode,
      scoredVotes > 0 ? weightedSum / scoredVotes : null,
    );
    stateScoredVotes += scoredVotes;
    stateWeightedSum += weightedSum;
  }
  return {
    byMunicipality,
    stateIndex: stateScoredVotes > 0 ? stateWeightedSum / stateScoredVotes : null,
  };
}

type ItemBruto = Omit<SpectrumMunicipalityItem, "value" | "band" | "rank">;

type TotaisDoEstado = {
  blockVotes: Record<SpectrumBlock, number>;
  unscoredByParty: Map<string, number>;
  scoredVotes: number;
  weightedSum: number;
  totalVotes: number;
};

function resolverComparacao(
  contests: SpectrumSourceContest[],
  contest: SpectrumSourceContest,
  comparisonContestId: string | null,
  index: PartySpectrumIndex,
) {
  const comparisonContest = comparisonContestId
    ? contests.find(
        (item) =>
          item.id === comparisonContestId && item.id !== contest.id,
      ) ?? null
    : null;
  const comparisonWave = comparisonContest
    ? index.waves.get(comparisonContest.waveYear) ??
      index.registry.metadata.waves[0]
    : null;
  const comparison = comparisonContest
    ? computeContestIndices(comparisonContest, index)
    : null;
  return { comparisonContest, comparisonWave, comparison };
}

function votosDoMunicipio(
  byParty: Record<string, number>,
  contest: SpectrumSourceContest,
  index: PartySpectrumIndex,
  unscoredByParty: Map<string, number>,
) {
  const blockVotes = emptyBlocks();
  let totalVotes = 0;
  let scoredVotes = 0;
  let weightedSum = 0;
  let leadingPartyCode = "";
  let leadingPartyVotes = 0;
  for (const [party, votes] of Object.entries(byParty)) {
    if (!Number.isFinite(votes) || votes <= 0) continue;
    totalVotes += votes;
    if (
      votes > leadingPartyVotes ||
      (votes === leadingPartyVotes && party.localeCompare(leadingPartyCode, "pt-BR") < 0)
    ) {
      leadingPartyVotes = votes;
      leadingPartyCode = party;
    }
    const resolved = resolvePartyScore(index, party, contest.waveYear);
    if (!resolved) {
      unscoredByParty.set(party, (unscoredByParty.get(party) ?? 0) + votes);
      continue;
    }
    scoredVotes += votes;
    weightedSum += votes * resolved.score;
    blockVotes[resolved.block] += votes;
  }
  return { blockVotes, totalVotes, scoredVotes, weightedSum, leadingPartyCode, leadingPartyVotes };
}

function partilha(blockVotes: Record<SpectrumBlock, number>, scoredVotes: number) {
  return {
    left: scoredVotes > 0 ? (blockVotes.left / scoredVotes) * 100 : 0,
    center: scoredVotes > 0 ? (blockVotes.center / scoredVotes) * 100 : 0,
    right: scoredVotes > 0 ? (blockVotes.right / scoredVotes) * 100 : 0,
  };
}

function itemDoMunicipio(
  municipality: MunicipalityProfile,
  contest: SpectrumSourceContest,
  contexto: { index: PartySpectrumIndex; comparison: ReturnType<typeof computeContestIndices> | null },
  totais: TotaisDoEstado,
): ItemBruto {
  const byParty = contest.municipalities[municipality.ibgeCode] ?? {};
  const votos = votosDoMunicipio(byParty, contest, contexto.index, totais.unscoredByParty);
  const { blockVotes, totalVotes, scoredVotes, weightedSum } = votos;
  const municipalIndex = scoredVotes > 0 ? weightedSum / scoredVotes : null;
  const comparisonIndex = contexto.comparison
    ? contexto.comparison.byMunicipality.get(municipality.ibgeCode) ?? null
    : null;
  const shift =
    municipalIndex !== null && comparisonIndex !== null
      ? municipalIndex - comparisonIndex
      : null;

  totais.totalVotes += totalVotes;
  totais.scoredVotes += scoredVotes;
  totais.weightedSum += weightedSum;
  totais.blockVotes.left += blockVotes.left;
  totais.blockVotes.center += blockVotes.center;
  totais.blockVotes.right += blockVotes.right;

  return {
    municipality,
    index: municipalIndex,
    comparisonIndex,
    shift,
    totalVotes,
    scoredVotes,
    unscoredVotes: totalVotes - scoredVotes,
    coveragePct: totalVotes > 0 ? (scoredVotes / totalVotes) * 100 : 0,
    blockVotes,
    blockSharePct: partilha(blockVotes, scoredVotes),
    leadingPartyCode: votos.leadingPartyCode,
    leadingPartyVotes: votos.leadingPartyVotes,
  };
}

function classificar(
  rawItems: ItemBruto[],
  metricId: SpectrumMetricId,
  sanitized: SpectrumState,
  registry: PartySpectrumRegistry,
) {
  const withValue = rawItems.map((item) => ({
    ...item,
    value: getMetricValue(metricId, item),
  }));
  const measurable = withValue.filter(
    (item): item is (typeof withValue)[number] & { value: number } =>
      item.value !== null && Number.isFinite(item.value),
  );
  const thresholds =
    sanitized.bandMode === "quantile"
      ? calculateQuantileThresholds(measurable.map((item) => item.value))
      : getAbsoluteThresholds(metricId, registry);
  const ranked = measurable
    .slice()
    .sort(
      (a, b) =>
        b.value - a.value ||
        a.municipality.name.localeCompare(b.municipality.name, "pt-BR"),
    );
  const rankById = new Map(
    ranked.map((item, position) => [item.municipality.ibgeCode, position + 1]),
  );
  const allItems: SpectrumMunicipalityItem[] = withValue.map((item) => ({
    ...item,
    band: item.value === null ? 0 : getAnalysisBand(item.value, thresholds),
    rank: rankById.get(item.municipality.ibgeCode) ?? 0,
  }));
  const activeBandSet = new Set(sanitized.activeBands);
  const direction = sanitized.sortDirection === "desc" ? -1 : 1;
  const filteredItems = allItems
    .filter((item) => item.value !== null && activeBandSet.has(item.band))
    .sort(
      (a, b) =>
        ((a.value ?? 0) - (b.value ?? 0)) * direction ||
        a.municipality.name.localeCompare(b.municipality.name, "pt-BR"),
    );
  return { thresholds, allItems, filteredItems };
}

function siglasSemNota(totais: TotaisDoEstado): SpectrumUnscoredParty[] {
  return [...totais.unscoredByParty.entries()]
    .map(([code, votes]) => ({
      code,
      votes,
      stateSharePct: totais.totalVotes > 0 ? (votes / totais.totalVotes) * 100 : 0,
    }))
    .sort((a, b) => b.votes - a.votes || a.code.localeCompare(b.code, "pt-BR"));
}

function leituraDoEstado(totais: TotaisDoEstado, stateComparisonIndex: number | null) {
  const stateIndex = totais.scoredVotes > 0 ? totais.weightedSum / totais.scoredVotes : null;
  return {
    stateIndex,
    stateComparisonIndex,
    stateShift:
      stateIndex !== null && stateComparisonIndex !== null
        ? stateIndex - stateComparisonIndex
        : null,
    stateBlockSharePct: partilha(totais.blockVotes, totais.scoredVotes),
    stateCoveragePct: totais.totalVotes > 0 ? (totais.scoredVotes / totais.totalVotes) * 100 : 0,
    stateTotalVotes: totais.totalVotes,
    stateScoredVotes: totais.scoredVotes,
  };
}

export function buildSpectrumModel(
  contests: SpectrumSourceContest[],
  municipalities: MunicipalityProfile[],
  index: PartySpectrumIndex,
  state: SpectrumState,
): SpectrumModel {
  const sanitized = sanitizeSpectrumState(state, contests);
  const contest = contests.find((item) => item.id === sanitized.contestId) ?? contests[0];
  const wave = index.waves.get(contest.waveYear) ?? index.registry.metadata.waves[0];
  const { comparisonContest, comparisonWave, comparison } = resolverComparacao(
    contests, contest, sanitized.comparisonContestId, index,
  );
  const metricId: SpectrumMetricId =
    sanitized.metricId === "shift" && !comparisonContest
      ? "index"
      : sanitized.metricId;

  const totais: TotaisDoEstado = {
    blockVotes: emptyBlocks(),
    unscoredByParty: new Map<string, number>(),
    scoredVotes: 0,
    weightedSum: 0,
    totalVotes: 0,
  };
  const rawItems = municipalities.map((municipality) =>
    itemDoMunicipio(municipality, contest, { index, comparison }, totais),
  );
  const { thresholds, allItems, filteredItems } = classificar(
    rawItems,
    metricId,
    sanitized,
    index.registry,
  );
  const focusedValues = filteredItems.map((item) => item.value ?? 0);
  const metric = SPECTRUM_METRICS.find((item) => item.id === metricId)!;

  return {
    contest,
    wave,
    comparisonContest,
    comparisonWave,
    metricId,
    metricLabel: metric.label,
    metricShortLabel: metric.shortLabel,
    bandMode: sanitized.bandMode,
    thresholds,
    bandCounts: ALL_ANALYSIS_BANDS.map(
      (band) =>
        allItems.filter((item) => item.value !== null && item.band === band).length,
    ),
    allItems,
    filteredItems,
    missingMunicipalityCount: allItems.filter((item) => item.value === null).length,
    focusedMinimum: focusedValues.length ? Math.min(...focusedValues) : 0,
    focusedMaximum: focusedValues.length ? Math.max(...focusedValues) : 0,
    ...leituraDoEstado(totais, comparison ? comparison.stateIndex : null),
    unscoredParties: siglasSemNota(totais),
    weightedByElectorate: false,
  };
}
