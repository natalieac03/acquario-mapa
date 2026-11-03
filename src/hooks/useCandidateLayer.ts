/**
 * Estado compartilhado entre a aba da candidata e a camada do mapa (mesmo pleito,
 * mesma métrica, faixas ativas), persistido: a aba é desmontada na troca de aba
 * e o estado precisa sobreviver a ela.
 */
import { useCallback } from "react";
import { usePersistentState } from "./usePersistentState";
import type { AnalysisBand } from "../types/analysis";
import type {
  CandidateDataset,
  CandidateLayerState,
  CandidateRankingMetricId,
  ElectorateIndex,
} from "../types/candidate/index.ts";
import { ALL_ANALYSIS_BANDS } from "../utils/analysis/index.ts";
import {
  getDefaultCandidateLayerState,
  sanitizeCandidateLayerState,
  toggleCandidateLayerBand,
} from "../utils/candidateLayer";

export function useCandidateLayer(
  dataset: CandidateDataset,
  electorateIndex: ElectorateIndex,
) {
  const [state, setState] = usePersistentState<CandidateLayerState>(
    "candidato:v1",
    (bruto) => sanitizeCandidateLayerState(bruto, dataset, electorateIndex),
  );


  const setContestId = useCallback((contestId: string) => {
    setState((current) => ({ ...current, contestId }));
  }, [setState]);

  const setMetricId = useCallback((metricId: CandidateRankingMetricId) => {
    setState((current) => ({ ...current, metricId }));
  }, [setState]);

  const toggleBand = useCallback((band: AnalysisBand) => {
    setState((current) => ({
      ...current,
      activeBands: toggleCandidateLayerBand(current.activeBands, band),
    }));
  }, [setState]);

  const showAllBands = useCallback(() => {
    setState((current) => ({ ...current, activeBands: [...ALL_ANALYSIS_BANDS] }));
  }, [setState]);

  const reset = useCallback(
    () => setState(getDefaultCandidateLayerState(dataset, electorateIndex)),
    [dataset, electorateIndex, setState],
  );

  return { state, setContestId, setMetricId, toggleBand, showAllBands, reset };
}
