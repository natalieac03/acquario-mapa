/** Histórico, favoritos e comparação de municípios, persistidos por usuário. */
import { useCallback } from "react";
import { usePersistentState } from "./usePersistentState";
import type { MunicipalitySelectionEvent } from "../types/workspace";
import {
  addComparisonId,
  addHistoryEntry,
  MAX_COMPARISON_ITEMS,
  removeMunicipalityId,
  sanitizeHistoryEntries,
  sanitizeMunicipalityIds,
  toggleMunicipalityId,
} from "../utils/workspace";


export function useTerritorialWorkspace(validIds: ReadonlySet<string>) {
  const [history, setHistory] = usePersistentState("municipality-history:v1", (bruto) =>
    sanitizeHistoryEntries(bruto, validIds),
  );
  const [favorites, setFavorites] = usePersistentState("municipality-favorites:v1", (bruto) =>
    sanitizeMunicipalityIds(bruto, validIds),
  );
  const [comparison, setComparison] = usePersistentState(
    "municipality-comparison:v1",
    (bruto) => sanitizeMunicipalityIds(bruto, validIds, MAX_COMPARISON_ITEMS),
  );

  const recordVisit = useCallback((event: MunicipalitySelectionEvent) => {
    setHistory((current) => addHistoryEntry(current, event));
  }, [setHistory]);

  const toggleFavorite = useCallback((id: string) => {
    setFavorites((current) => toggleMunicipalityId(current, id));
  }, [setFavorites]);

  const addToComparison = useCallback((id: string) => {
    setComparison((current) => addComparisonId(current, id));
  }, [setComparison]);

  const removeFromComparison = useCallback((id: string) => {
    setComparison((current) => removeMunicipalityId(current, id));
  }, [setComparison]);

  const clearHistory = useCallback(() => setHistory([]), [setHistory]);
  const clearComparison = useCallback(() => setComparison([]), [setComparison]);

  return {
    history,
    favorites,
    comparison,
    recordVisit,
    toggleFavorite,
    addToComparison,
    removeFromComparison,
    clearHistory,
    clearComparison,
  };
}
