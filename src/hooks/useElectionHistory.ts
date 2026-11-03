/**
 * Estado persistido da camada de eleições. Tolera snapshot pendente
 * (`contests: []`): o estado nasce neutro e os setters viram no-op (sem pleito
 * não há candidatura a comparar), a camada some e o resto segue.
 */
import { usePersistentState } from "./usePersistentState";
import type { AnalysisBand, AnalysisSortDirection } from "../types/analysis";
import type {
  ElectionDataset,
  ElectionMetricId,
  ElectionState,
} from "../types/elections";
import {
  changeElectionCandidate,
  changeElectionComparisonContest,
  changeElectionContest,
  getDefaultElectionState,
  sanitizeElectionState,
  toggleElectionBand,
} from "../utils/elections/index.ts";

export function useElectionHistory(dataset: ElectionDataset) {
  const [state, setState] = usePersistentState<ElectionState>(
    "election-history:v1",
    (bruto) => sanitizeElectionState(bruto, dataset),
  );


  return {
    state,
    setContestId: (contestId: string) =>
      setState((current) => changeElectionContest(current, contestId, dataset)),
    setCandidateId: (candidateId: string) =>
      setState((current) => changeElectionCandidate(current, candidateId, dataset)),
    setMetricId: (metricId: ElectionMetricId) =>
      setState((current) => ({ ...current, metricId })),
    setComparisonContestId: (contestId: string) =>
      setState((current) =>
        changeElectionComparisonContest(current, contestId, dataset),
      ),
    setComparisonCandidateId: (candidateId: string) =>
      setState((current) => {
        const contest =
          dataset.contests.find(
            (item) => item.id === current.comparisonContestId,
          ) ?? dataset.contests[0];
        if (!contest) return current;
        const candidate = contest.candidates.find(
          (item) => item.id === candidateId,
        );
        return candidate
          ? { ...current, comparisonCandidateId: candidate.id }
          : current;
      }),
    toggleBand: (band: AnalysisBand) =>
      setState((current) => ({
        ...current,
        activeBands: toggleElectionBand(current.activeBands, band),
      })),
    showAllBands: () =>
      setState((current) => ({ ...current, activeBands: [0, 1, 2, 3, 4] })),
    setSortDirection: (sortDirection: AnalysisSortDirection) =>
      setState((current) => ({ ...current, sortDirection })),
    reset: () => setState(getDefaultElectionState(dataset)),
  };
}
