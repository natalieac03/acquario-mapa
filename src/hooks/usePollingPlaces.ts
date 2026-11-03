/**
 * Estado persistido da camada submunicipal + carregamento SOB DEMANDA dos dados.
 *
 * - Nada é buscado com `active` falso: os locais descem na primeira abertura da
 *   camada, os votos quando o pleito é selecionado; pollingData cacheia em memória.
 * - O status de carga fica em ref, fora das dependências do efeito (ver
 *   utils/pollingLoad.ts). Trocar de pleito volta o status para "idle" antes de
 *   pedir, senão o resultado do pleito anterior bloquearia o download.
 * - Os votos por sigla descem mesmo com a medida da candidata ativa: sem eles o
 *   alternador não teria sigla para oferecer.
 * - Três medidas: sigla (vazia = índice ideológico, normalizada para null; a
 *   escolha sobrevive à troca de pleito e o modelo só aceita sigla com voto no
 *   pleito atual) e votos da candidata (candidateContestId; vazio volta à régua
 *   sem tocar `contestId`). useCampo só troca o campo quando o valor muda.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePersistentState } from "./usePersistentState";
import type { AnalysisBand, AnalysisSortDirection } from "../types/analysis";
import type {
  PollingDataStatus,
  PollingPlace,
  PollingPlacesMetadata,
  PollingState,
  PollingViewMode,
} from "../types/pollingPlaces";
import type { SpectrumSourceContest } from "../types/spectrum";
import { ALL_ANALYSIS_BANDS } from "../utils/analysis/index.ts";
import {
  resetPollingLoadKey,
  runPollingLoad,
} from "../utils/pollingLoad";
import {
  getDefaultPollingState,
  getPollingContestId,
  sanitizePollingState,
  togglePollingBand,
} from "../utils/pollingPlaces/index.ts";
import { STATE_UF } from "../utils/state";

function useLocaisDaCamada(active: boolean) {
  const [places, setPlaces] = useState<PollingPlace[]>([]);
  const [placesMetadata, setPlacesMetadata] =
    useState<PollingPlacesMetadata | null>(null);
  const [placesStatus, setPlacesStatus] = useState<PollingDataStatus>("idle");
  const placesStatusRef = useRef<PollingDataStatus>("idle");

  useEffect(() => {
    if (!active) return;
    return runPollingLoad(placesStatusRef, () => import("../utils/pollingData").then((m) => m.loadPollingPlaces(STATE_UF), () => null), {
      publish: setPlacesStatus,
      receive: (dataset) => {
        setPlacesMetadata(dataset?.metadata ?? null);
        setPlaces(dataset?.places ?? []);
        return dataset !== null && dataset.places.length > 0;
      },
      reject: () => setPlaces([]),
    });
  }, [active]);
  return { places, placesMetadata, placesStatus };
}

function useVotosDoPleito(active: boolean, placesStatus: PollingDataStatus, pollingContestId: string) {
  const [votes, setVotes] = useState<Record<
    string,
    Record<string, number>
  > | null>(null);
  const [votesStatus, setVotesStatus] = useState<PollingDataStatus>("idle");
  const votesStatusRef = useRef<PollingDataStatus>("idle");
  const votesContestRef = useRef("");

  useEffect(() => {
    if (!active || placesStatus !== "ready" || !pollingContestId) return;
    resetPollingLoadKey(votesStatusRef, votesContestRef, pollingContestId);
    return runPollingLoad(
      votesStatusRef,
      () => import("../utils/pollingData").then((m) => m.loadPollingVotes(pollingContestId), () => null),
      {
        publish: setVotesStatus,
        receive: (dataset) => {
          setVotes(dataset?.votes ?? null);
          return dataset !== null;
        },
        reject: () => setVotes(null),
      },
    );
  }, [active, placesStatus, pollingContestId]);
  return { votes, votesStatus };
}

type AtualizarEstado = (atualizar: (current: PollingState) => PollingState) => void;

function useCampo<K extends keyof PollingState>(setState: AtualizarEstado, campo: K) {
  return useCallback(
    (valor: PollingState[K]) => {
      setState((current) => (current[campo] === valor ? current : { ...current, [campo]: valor }));
    },
    [setState, campo],
  );
}

function useAcoesDosLocais(setState: AtualizarEstado) {
  const setContestId = useCallback((contestId: string) => {
    setState((current) => ({ ...current, contestId }));
  }, [setState]);

  const setViewMode = useCallback((viewMode: PollingViewMode) => {
    setState((current) => ({ ...current, viewMode }));
  }, [setState]);

  const trocarSigla = useCampo(setState, "partyCode");
  const setPartyCode = useCallback(
    (partyCode: string | null) => trocarSigla(partyCode ? partyCode : null),
    [trocarSigla],
  );

  const trocarPleitoDaCandidata = useCampo(setState, "candidateContestId");
  const setCandidateContestId = useCallback(
    (contestId: string | null) => trocarPleitoDaCandidata(contestId ? contestId : null),
    [trocarPleitoDaCandidata],
  );

  const setCandidateRate = useCampo(setState, "candidateRate");
  const setMunicipalityId = useCampo(setState, "municipalityId");

  const setSortDirection = useCallback((sortDirection: AnalysisSortDirection) => {
    setState((current) => ({ ...current, sortDirection }));
  }, [setState]);

  const toggleBand = useCallback((band: AnalysisBand) => {
    setState((current) => ({
      ...current,
      activeBands: togglePollingBand(current.activeBands, band),
    }));
  }, [setState]);

  const showAllBands = useCallback(() => {
    setState((current) => ({ ...current, activeBands: [...ALL_ANALYSIS_BANDS] }));
  }, [setState]);

  return {
    setContestId,
    setViewMode,
    setPartyCode,
    setCandidateContestId,
    setCandidateRate,
    setMunicipalityId,
    setSortDirection,
    toggleBand,
    showAllBands,
  };
}

export function usePollingPlaces(
  contests: SpectrumSourceContest[],
  active: boolean,
) {
  const [state, setState] = usePersistentState<PollingState>(
    "polling:v1",
    (bruto) => sanitizePollingState(bruto, contests),
  );
  const contest = useMemo(
    () =>
      contests.find((item) => item.id === state.contestId) ?? contests[0] ?? null,
    [contests, state.contestId],
  );
  const pollingContestId = contest ? getPollingContestId(contest) : "";
  const { places, placesMetadata, placesStatus } = useLocaisDaCamada(active);
  const { votes, votesStatus } = useVotosDoPleito(active, placesStatus, pollingContestId);
  const acoes = useAcoesDosLocais(setState);
  const reset = useCallback(
    () => setState(getDefaultPollingState(contests)),
    [contests, setState],
  );

  return {
    state,
    contest,
    places,
    placesMetadata,
    placesStatus,
    votes,
    votesStatus,
    ...acoes,
    reset,
  };
}
