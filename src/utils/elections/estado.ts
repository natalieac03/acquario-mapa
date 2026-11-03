/**
 * Estado do histórico eleitoral no mapa: padrão, saneamento e troca de pleito,
 * candidatura e comparação.
 * - Snapshot pendente (contests: []) não derruba o app: o padrão é um estado neutro
 *   (identificadores vazios/nulos, ausência declarada, nunca pleito com votos zerados)
 *   e as trocas devolvem o estado como está. Pleito sem candidaturas volta ao padrão.
 * - Comparação só com o mesmo cargo e turno; senão, o primeiro pleito comparável.
 *   A candidatura comparada é a pedida, se existir no pleito comparado; senão, a
 *   equivalente à principal.
 */
import { ALL_ANALYSIS_BANDS } from "../analysis/index.ts";
import type { AnalysisBand } from "../../types/analysis";
import type { ElectionCandidate, ElectionContest, ElectionDataset, ElectionState } from "../../types/elections";
import { findComparableCandidate, getCandidate, getComparableContests, getContest } from "./pleitos.ts";

function getEmptyElectionState(): ElectionState {
  return {
    contestId: "",
    candidateId: "",
    metricId: "share",
    comparisonContestId: "",
    comparisonCandidateId: null,
    activeBands: [...ALL_ANALYSIS_BANDS],
    sortDirection: "desc",
  };
}

export function getDefaultElectionState(dataset: ElectionDataset): ElectionState {
  const contest = dataset.contests[0];
  if (!contest) return getEmptyElectionState();
  const candidate = contest.candidates[0];
  if (!candidate) return getEmptyElectionState();
  const comparisonContest = getComparableContests(dataset, contest)[0] ?? contest;
  const comparisonCandidate = findComparableCandidate(candidate, comparisonContest);
  return {
    contestId: contest.id,
    candidateId: candidate.id,
    metricId: "share",
    comparisonContestId: comparisonContest.id,
    comparisonCandidateId: comparisonCandidate?.id ?? null,
    activeBands: [...ALL_ANALYSIS_BANDS],
    sortDirection: "desc",
  };
}

function comparacaoSaneada(
  raw: Record<string, unknown>,
  dataset: ElectionDataset,
  contest: ElectionContest,
): ElectionContest {
  const comparisonContestCandidate =
    typeof raw.comparisonContestId === "string"
      ? getContest(dataset, raw.comparisonContestId)
      : undefined;
  return comparisonContestCandidate &&
    comparisonContestCandidate.id !== contest.id &&
    comparisonContestCandidate.officeCode === contest.officeCode &&
    comparisonContestCandidate.round === contest.round
    ? comparisonContestCandidate
    : getComparableContests(dataset, contest)[0] ?? contest;
}

function candidaturaDeComparacao(
  raw: Record<string, unknown>,
  comparisonContest: ElectionContest,
  primaryCandidate: ElectionCandidate,
) {
  return typeof raw.comparisonCandidateId === "string"
    ? getCandidate(comparisonContest, raw.comparisonCandidateId) ??
        findComparableCandidate(primaryCandidate, comparisonContest)
    : findComparableCandidate(primaryCandidate, comparisonContest);
}

function faixasSaneadas(raw: Record<string, unknown>): AnalysisBand[] {
  const activeBands = Array.isArray(raw.activeBands)
    ? Array.from(
        new Set(
          raw.activeBands.filter(
            (band): band is AnalysisBand =>
              typeof band === "number" && Number.isInteger(band) && band >= 0 && band <= 4,
          ),
        ),
      ).sort((a, b) => a - b)
    : [];
  return activeBands.length ? activeBands : [...ALL_ANALYSIS_BANDS];
}

export function sanitizeElectionState(
  value: unknown,
  dataset: ElectionDataset,
): ElectionState {
  const fallback = getDefaultElectionState(dataset);
  if (dataset.contests.length === 0) return fallback;
  if (!value || typeof value !== "object") return fallback;
  const raw = value as Record<string, unknown>;
  const contest =
    typeof raw.contestId === "string"
      ? getContest(dataset, raw.contestId)
      : undefined;
  if (!contest) return fallback;
  const candidate =
    typeof raw.candidateId === "string"
      ? getCandidate(contest, raw.candidateId)
      : undefined;
  const comparisonContest = comparacaoSaneada(raw, dataset, contest);
  const primaryCandidate = candidate ?? contest.candidates[0];
  if (!primaryCandidate) return fallback;
  const comparisonCandidate = candidaturaDeComparacao(raw, comparisonContest, primaryCandidate);
  const activeBands = faixasSaneadas(raw);
  return {
    contestId: contest.id,
    candidateId: primaryCandidate.id,
    metricId: raw.metricId === "votes" || raw.metricId === "swing" ? raw.metricId : "share",
    comparisonContestId: comparisonContest.id,
    comparisonCandidateId: comparisonCandidate?.id ?? null,
    activeBands,
    sortDirection: raw.sortDirection === "asc" ? "asc" : "desc",
  };
}

export function changeElectionContest(
  state: ElectionState,
  contestId: string,
  dataset: ElectionDataset,
): ElectionState {
  const currentContest = getContest(dataset, state.contestId) ?? dataset.contests[0];
  if (!currentContest) return state;
  const currentCandidate =
    getCandidate(currentContest, state.candidateId) ?? currentContest.candidates[0];
  const contest = getContest(dataset, contestId) ?? currentContest;
  const candidate =
    (currentCandidate ? findComparableCandidate(currentCandidate, contest) : null) ??
    contest.candidates[0];
  if (!candidate) return state;
  const comparisonContest = getComparableContests(dataset, contest)[0] ?? contest;
  const comparisonCandidate = findComparableCandidate(candidate, comparisonContest);
  return {
    ...state,
    contestId: contest.id,
    candidateId: candidate.id,
    comparisonContestId: comparisonContest.id,
    comparisonCandidateId: comparisonCandidate?.id ?? null,
  };
}

export function changeElectionCandidate(
  state: ElectionState,
  candidateId: string,
  dataset: ElectionDataset,
): ElectionState {
  const contest = getContest(dataset, state.contestId) ?? dataset.contests[0];
  if (!contest) return state;
  const candidate = getCandidate(contest, candidateId) ?? contest.candidates[0];
  if (!candidate) return state;
  const comparisonContest =
    getContest(dataset, state.comparisonContestId) ?? contest;
  const comparisonCandidate = findComparableCandidate(candidate, comparisonContest);
  return {
    ...state,
    candidateId: candidate.id,
    comparisonCandidateId: comparisonCandidate?.id ?? null,
  };
}

export function changeElectionComparisonContest(
  state: ElectionState,
  contestId: string,
  dataset: ElectionDataset,
): ElectionState {
  const primaryContest = getContest(dataset, state.contestId) ?? dataset.contests[0];
  if (!primaryContest) return state;
  const primaryCandidate =
    getCandidate(primaryContest, state.candidateId) ?? primaryContest.candidates[0];
  const alternatives = getComparableContests(dataset, primaryContest);
  const contest =
    alternatives.find((item) => item.id === contestId) ??
    alternatives[0] ??
    primaryContest;
  const candidate = primaryCandidate
    ? findComparableCandidate(primaryCandidate, contest)
    : null;
  return {
    ...state,
    comparisonContestId: contest.id,
    comparisonCandidateId: candidate?.id ?? null,
  };
}
