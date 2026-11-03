/**
 * Estado persistido da análise territorial; estado vindo de link compartilhado
 * vence o salvo.
 */
import { useCallback } from "react";
import { usePersistentState } from "./usePersistentState";
import type {
  AnalysisBand,
  AnalysisMetricId,
  AnalysisSortDirection,
} from "../types/analysis";
import {
  ALL_ANALYSIS_BANDS,
  getDefaultAnalysisState,
  sanitizeAnalysisState,
  toggleAnalysisBand,
} from "../utils/analysis/index.ts";

export function useTerritorialAnalysis(initialState?: unknown) {
  const [state, setState] = usePersistentState(
    "territorial-analysis:v1",
    sanitizeAnalysisState,
    { origem: (lerSalvo) => (initialState === undefined ? lerSalvo() : initialState) },
  );


  const setMetricId = useCallback((metricId: AnalysisMetricId) => {
    setState((current) => ({ ...current, metricId }));
  }, [setState]);

  const setSortDirection = useCallback(
    (sortDirection: AnalysisSortDirection) => {
      setState((current) => ({ ...current, sortDirection }));
    },
    [setState],
  );

  const toggleBand = useCallback((band: AnalysisBand) => {
    setState((current) => ({
      ...current,
      activeBands: toggleAnalysisBand(current.activeBands, band),
    }));
  }, [setState]);

  const showAllBands = useCallback(() => {
    setState((current) => ({
      ...current,
      activeBands: [...ALL_ANALYSIS_BANDS],
    }));
  }, [setState]);

  const resetAnalysis = useCallback(() => setState(getDefaultAnalysisState()), [setState]);

  return {
    state,
    setMetricId,
    setSortDirection,
    toggleBand,
    showAllBands,
    resetAnalysis,
  };
}
