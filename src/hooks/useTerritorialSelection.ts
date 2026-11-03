/**
 * Recorte de municípios escolhidos (persistido) e o modo de seleção no mapa;
 * recorte vindo de link compartilhado vence o salvo.
 */
import { useCallback, useState } from "react";
import { usePersistentState } from "./usePersistentState";
import {
  addTerritorialSelectionIds,
  MAX_TERRITORIAL_SELECTION,
  sanitizeTerritorialSelectionIds,
  toggleTerritorialSelectionId,
} from "../utils/selection";

export function useTerritorialSelection(
  validIds: ReadonlySet<string>,
  sharedIds: string[] | null = null,
) {
  const [ids, setIds] = usePersistentState(
    "territorial-selection:v1",
    (bruto) => sanitizeTerritorialSelectionIds(bruto, validIds),
    { origem: (lerSalvo) => (sharedIds === null ? lerSalvo() : sharedIds) },
  );
  const [mapMode, setMapMode] = useState(false);


  const toggleId = useCallback((id: string) => {
    setIds((current) => toggleTerritorialSelectionId(current, id));
  }, [setIds]);

  const addIds = useCallback(
    (candidates: string[]) => {
      setIds((current) =>
        addTerritorialSelectionIds(current, candidates, validIds),
      );
    },
    [validIds, setIds],
  );

  const removeId = useCallback((id: string) => {
    setIds((current) => current.filter((candidate) => candidate !== id));
  }, [setIds]);

  const clear = useCallback(() => {
    setIds([]);
    setMapMode(false);
  }, [setIds]);

  return {
    ids,
    mapMode,
    isFull: ids.length >= MAX_TERRITORIAL_SELECTION,
    toggleId,
    addIds,
    removeId,
    clear,
    setMapMode,
  };
}
