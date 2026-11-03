/**
 * Modelo do histórico eleitoral no mapa: faixa por quantil, posição no estado e recorte
 * das faixas ativas na ordem pedida.
 * - Devolve null quando o histórico ainda é placeholder (nenhum pleito ou pleito sem
 *   candidaturas), ou quando falta pleito, candidatura ou comparação no estado saneado:
 *   quem chama esconde a camada e explica o porquê; nada de mapa pintado com zeros.
 * - Sem candidatura equivalente a métrica "swing" fica indisponível: o mapa cai para
 *   "share" e a interface explica o motivo.
 */
import { ALL_ANALYSIS_BANDS, calculateQuantileThresholds, getAnalysisBand } from "../analysis/index.ts";
import type { ElectionCandidate, ElectionContest, ElectionDataset, ElectionMetricId, ElectionModel, ElectionState } from "../../types/elections";
import type { MunicipalityProfile } from "../../types/electorate";
import { sanitizeElectionState } from "./estado.ts";
import { ELECTION_METRICS, getCandidate, getContest, isElectionDatasetPendente } from "./pleitos.ts";

function getMetricValue(
  metricId: ElectionMetricId,
  votes: number,
  sharePct: number,
  comparisonSharePct: number,
) {
  if (metricId === "votes") return votes;
  if (metricId === "swing") return sharePct - comparisonSharePct;
  return sharePct;
}

type Recorte = {
  contest: ElectionContest;
  candidate: ElectionCandidate;
  comparisonContest: ElectionContest;
  comparisonCandidate: ElectionCandidate | null;
  metricId: ElectionMetricId;
};

const ROTULO_CURTO: Partial<Record<ElectionMetricId, string>> = {
  votes: "Votos",
  swing: "Diferença (p.p.)",
};

function itemDoMunicipio(municipality: MunicipalityProfile, recorte: Recorte) {
  const { contest, candidate, comparisonContest, comparisonCandidate, metricId } = recorte;
  const result = contest.municipalities[municipality.ibgeCode];
  const comparisonResult =
    comparisonContest.municipalities[municipality.ibgeCode];
  const votes = result?.votes[candidate.id] ?? 0;
  const validVotes = result?.validVotes ?? 0;
  const comparisonVotes = comparisonCandidate
    ? comparisonResult?.votes[comparisonCandidate.id] ?? 0
    : 0;
  const comparisonValidVotes = comparisonResult?.validVotes ?? 0;
  const sharePct = validVotes > 0 ? (votes / validVotes) * 100 : 0;
  const comparisonSharePct =
    comparisonCandidate && comparisonValidVotes > 0
      ? (comparisonVotes / comparisonValidVotes) * 100
      : 0;
  return {
    municipality,
    votes,
    validVotes,
    sharePct,
    comparisonVotes,
    comparisonValidVotes,
    comparisonSharePct,
    value: getMetricValue(
      metricId,
      votes,
      sharePct,
      comparisonSharePct,
    ),
    winner: result?.winnerCandidateId === candidate.id,
  };
}

function classificar(rawItems: Array<ReturnType<typeof itemDoMunicipio>>, sanitized: ElectionState) {
  const thresholds = calculateQuantileThresholds(rawItems.map((item) => item.value));
  const ranked = [...rawItems].sort(
    (a, b) => b.value - a.value || a.municipality.name.localeCompare(b.municipality.name, "pt-BR"),
  );
  const rankById = new Map(
    ranked.map((item, index) => [item.municipality.ibgeCode, index + 1]),
  );
  const allItems = rawItems.map((item) => ({
    ...item,
    band: getAnalysisBand(item.value, thresholds),
    rank: rankById.get(item.municipality.ibgeCode) ?? 0,
  }));
  const direction = sanitized.sortDirection === "desc" ? -1 : 1;
  const filteredItems = allItems
    .filter((item) => sanitized.activeBands.includes(item.band))
    .sort(
      (a, b) =>
        (a.value - b.value) * direction ||
        a.municipality.name.localeCompare(b.municipality.name, "pt-BR"),
    );
  return { thresholds, allItems, filteredItems };
}

function recorteDoEstado(dataset: ElectionDataset, sanitized: ElectionState): Recorte | null {
  const contest = getContest(dataset, sanitized.contestId) ?? dataset.contests[0];
  if (!contest) return null;
  const candidate = getCandidate(contest, sanitized.candidateId) ?? contest.candidates[0];
  if (!candidate) return null;
  const comparisonContest =
    getContest(dataset, sanitized.comparisonContestId) ?? contest;
  const comparisonCandidate = sanitized.comparisonCandidateId
    ? getCandidate(comparisonContest, sanitized.comparisonCandidateId) ?? null
    : null;
  const metricId: ElectionMetricId =
    sanitized.metricId === "swing" && !comparisonCandidate
      ? "share"
      : sanitized.metricId;
  return { contest, candidate, comparisonContest, comparisonCandidate, metricId };
}

export function buildElectionModel(
  dataset: ElectionDataset,
  municipalities: MunicipalityProfile[],
  state: ElectionState,
): ElectionModel | null {
  if (isElectionDatasetPendente(dataset)) return null;
  const sanitized = sanitizeElectionState(state, dataset);
  const recorte = recorteDoEstado(dataset, sanitized);
  if (!recorte) return null;
  const { contest, candidate, comparisonContest, comparisonCandidate, metricId } = recorte;
  const rawItems = municipalities.map((municipality) => itemDoMunicipio(municipality, recorte));
  const { thresholds, allItems, filteredItems } = classificar(rawItems, sanitized);
  const focusedValues = filteredItems.map((item) => item.value);
  const metric = ELECTION_METRICS.find((item) => item.id === metricId)!;
  const bestMunicipality = [...allItems].sort(
    (a, b) => b.sharePct - a.sharePct,
  )[0];
  return {
    contest,
    candidate,
    comparisonContest,
    comparisonCandidate,
    metricId,
    metricLabel: metric.label,
    metricShortLabel: ROTULO_CURTO[metricId] ?? "% dos votos válidos",
    thresholds,
    bandCounts: ALL_ANALYSIS_BANDS.map(
      (band) => allItems.filter((item) => item.band === band).length,
    ),
    allItems,
    filteredItems,
    focusedMinimum: focusedValues.length ? Math.min(...focusedValues) : 0,
    focusedMaximum: focusedValues.length ? Math.max(...focusedValues) : 0,
    stateValue: getMetricValue(
      metricId,
      candidate.stateVotes,
      candidate.stateSharePct,
      comparisonCandidate?.stateSharePct ?? 0,
    ),
    stateSharePct: candidate.stateSharePct,
    comparisonStateSharePct: comparisonCandidate?.stateSharePct ?? 0,
    stateVotes: candidate.stateVotes,
    municipalitiesWon: candidate.municipalitiesWon,
    bestMunicipality,
  };
}
