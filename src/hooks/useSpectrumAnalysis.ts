/**
 * Estado persistido da camada de espectro ideológico. O pleito analisado nunca
 * pode ser também o de comparação: escolher um zera o outro quando coincidem.
 */
import { useCallback } from "react";
import { usePersistentState } from "./usePersistentState";
import type { AnalysisBand, AnalysisSortDirection } from "../types/analysis";
import type {
  SpectrumBandMode,
  SpectrumMetricId,
  SpectrumSourceContest,
  SpectrumState,
} from "../types/spectrum";
import { ALL_ANALYSIS_BANDS } from "../utils/analysis/index.ts";
import {
  getDefaultSpectrumState,
  sanitizeSpectrumState,
  toggleSpectrumBand,
} from "../utils/spectrum/index.ts";

export function useSpectrumAnalysis(contests: SpectrumSourceContest[]) {
  const [state, setState] = usePersistentState<SpectrumState>(
    "spectrum:v1",
    (bruto) => sanitizeSpectrumState(bruto, contests),
  );


  const setContestId = useCallback((contestId: string) => {
    setState((current) => ({
      ...current,
      contestId,
      comparisonContestId:
        current.comparisonContestId === contestId
          ? null
          : current.comparisonContestId,
    }));
  }, [setState]);

  const setComparisonContestId = useCallback(
    (comparisonContestId: string | null) => {
      setState((current) => ({
        ...current,
        comparisonContestId:
          comparisonContestId === current.contestId ? null : comparisonContestId,
      }));
    },
    [setState],
  );

  const setMetricId = useCallback((metricId: SpectrumMetricId) => {
    setState((current) => ({ ...current, metricId }));
  }, [setState]);

  const setBandMode = useCallback((bandMode: SpectrumBandMode) => {
    setState((current) => ({ ...current, bandMode }));
  }, [setState]);

  const setSortDirection = useCallback((sortDirection: AnalysisSortDirection) => {
    setState((current) => ({ ...current, sortDirection }));
  }, [setState]);

  const toggleBand = useCallback((band: AnalysisBand) => {
    setState((current) => ({
      ...current,
      activeBands: toggleSpectrumBand(current.activeBands, band),
    }));
  }, [setState]);

  const showAllBands = useCallback(() => {
    setState((current) => ({ ...current, activeBands: [...ALL_ANALYSIS_BANDS] }));
  }, [setState]);

  const reset = useCallback(
    () => setState(getDefaultSpectrumState(contests)),
    [contests, setState],
  );

  return {
    state,
    setContestId,
    setComparisonContestId,
    setMetricId,
    setBandMode,
    setSortDirection,
    toggleBand,
    showAllBands,
    reset,
  };
}
