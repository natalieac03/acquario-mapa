/**
 * Estado da busca territorial: texto, lista aberta, item ativo, retorno ao usuário e
 * o local escolhido.
 *
 * - CEP completo vira um item só; CEP incompleto não lista nada; o resto mistura
 *   municípios e Places. A lista só abre com texto e algo a mostrar.
 * - A consulta de CEP é cancelável: uma nova (ou a limpeza) aborta a anterior.
 * - Escolher um resultado do Places fecha a sessão de autocomplete.
 * - A busca volta ao estado inicial quando `resetKey` muda: só ele dispara a
 *   limpeza; os setters e refs nas dependências são estáveis.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CepLookupError } from "../../services/cep";
import type {
  MunicipalitySearchOption,
  PlaceSearchResolution,
  PlaceSearchTarget,
  SelectedTerritorialLocation,
} from "../../types/search";
import { getCepDigits, isCepQuery, isCompleteCep, searchMunicipalities } from "../../utils/search";
import { localizarCep, localizarLugar } from "./localizacao.ts";
import type { Feedback, ResultItem } from "./tipos.ts";
import { useBibliotecasDoGoogle, usePrevisoesDoGoogle } from "./usePrevisoesDoGoogle.ts";

export type PropsDaBusca = {
  municipalities: MunicipalitySearchOption[];
  disabled: boolean;
  resetKey: number;
  onMunicipalitySelect: (municipality: MunicipalitySearchOption, source: "municipality" | "cep") => void;
  onPlaceSelect: (target: PlaceSearchTarget) => PlaceSearchResolution;
  onClear: () => void;
};

function montarResultados(
  query: string,
  localResults: MunicipalitySearchOption[],
  placePredictions: google.maps.places.PlacePrediction[],
): ResultItem[] {
  if (isCompleteCep(query)) {
    const digits = getCepDigits(query);
    return [{ key: `cep-${digits}`, type: "cep", digits }];
  }
  if (isCepQuery(query)) return [];
  const municipalityItems: ResultItem[] = localResults.map((municipality) => ({
    key: `municipality-${municipality.id}`,
    type: "municipality" as const,
    municipality,
  }));
  const placeItems: ResultItem[] = placePredictions.map((prediction) => ({
    key: `place-${prediction.placeId}`,
    type: "place" as const,
    prediction,
  }));
  return [...municipalityItems, ...placeItems].slice(0, 10);
}

function useEstadoDaBusca(municipalities: MunicipalitySearchOption[]) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<SelectedTerritorialLocation | null>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const bibliotecas = useBibliotecasDoGoogle();
  const cepQuery = isCepQuery(query);
  const completeCep = isCompleteCep(query);
  const previsoes = usePrevisoesDoGoogle({ query, cepQuery, open }, bibliotecas.places, sessionTokenRef);
  const localResults = useMemo(() => searchMunicipalities(query, municipalities, 4), [municipalities, query]);
  const resultItems = useMemo(
    () => montarResultados(query, localResults, previsoes.placePredictions),
    [localResults, previsoes.placePredictions, query],
  );

  useEffect(() => {
    setActiveIndex(resultItems.length > 0 ? 0 : -1);
  }, [resultItems]);

  return {
    ...{ query, setQuery, open, setOpen, activeIndex, setActiveIndex, feedback, setFeedback },
    ...{ selectedLocation, setSelectedLocation, sessionTokenRef, bibliotecas, cepQuery, completeCep },
    ...{ previsoes, resultItems },
  };
}

type EstadoDaBusca = ReturnType<typeof useEstadoDaBusca>;

function listaVisivel(busca: EstadoDaBusca) {
  const { open, query, resultItems, cepQuery, completeCep } = busca;
  const { placesStatus, placePredictions } = busca.previsoes;
  return (
    open &&
    query.trim().length > 0 &&
    (resultItems.length > 0 ||
      placesStatus === "loading" ||
      placesStatus === "error" ||
      (cepQuery && !completeCep) ||
      (placesStatus === "ready" && placePredictions.length === 0))
  );
}

function useConsultaDeCep(estado: EstadoDaBusca, props: PropsDaBusca) {
  const { municipalities, onPlaceSelect } = props;
  const { setOpen, setFeedback, setQuery, setSelectedLocation, bibliotecas } = estado;
  const [cepLoading, setCepLoading] = useState(false);
  const cepControllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => cepControllerRef.current?.abort(), []);

  const searchCep = useCallback(
    async (digits: string) => {
      cepControllerRef.current?.abort();
      const controller = new AbortController();
      cepControllerRef.current = controller;
      setOpen(false);
      setCepLoading(true);
      setFeedback({ tone: "info", message: "Consultando o CEP…" });
      try {
        const achado = await localizarCep(digits, controller.signal, {
          municipalities,
          carregarGeocoding: bibliotecas.geocoding,
          onPlaceSelect,
        });
        setQuery(achado.query);
        setSelectedLocation(achado.local);
        setFeedback({ tone: "success", message: achado.mensagem });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.error("Falha na consulta de CEP", error);
        setFeedback({
          tone: "error",
          message: error instanceof CepLookupError ? error.message : "Não foi possível consultar o CEP agora.",
        });
      } finally {
        if (cepControllerRef.current === controller) setCepLoading(false);
      }
    },
    [bibliotecas.geocoding, municipalities, onPlaceSelect, setFeedback, setOpen, setQuery, setSelectedLocation],
  );

  return { cepLoading, searchCep, cepControllerRef };
}

function useEscolhaDeLugar(estado: EstadoDaBusca, props: PropsDaBusca) {
  const { municipalities, onPlaceSelect } = props;
  const { setOpen, setFeedback, setQuery, setSelectedLocation, sessionTokenRef } = estado;
  const { setPlacePredictions } = estado.previsoes;
  const [placeLoading, setPlaceLoading] = useState(false);

  const selectPlace = useCallback(
    async (prediction: google.maps.places.PlacePrediction) => {
      setOpen(false);
      setPlacePredictions([]);
      sessionTokenRef.current = null;
      setPlaceLoading(true);
      setFeedback({ tone: "info", message: "Localizando no mapa…" });
      try {
        const achado = await localizarLugar(prediction, municipalities, onPlaceSelect);
        if ("erro" in achado) {
          setFeedback({ tone: "error", message: achado.erro });
          return;
        }
        setSelectedLocation(achado.local);
        setQuery(achado.query);
        setOpen(false);
        setFeedback({ tone: "success", message: achado.mensagem });
      } catch (error) {
        console.error("Falha ao selecionar local do Google Places", error);
        setFeedback({
          tone: "error",
          message: error instanceof Error ? error.message : "Não foi possível abrir este local.",
        });
      } finally {
        setPlaceLoading(false);
      }
    },
    [municipalities, onPlaceSelect, sessionTokenRef, setFeedback, setOpen, setPlacePredictions, setQuery, setSelectedLocation],
  );

  return { placeLoading, selectPlace };
}

function mensagemSemResultado(query: string, cepQuery: boolean) {
  if (cepQuery) return "Digite um CEP com 8 números.";
  return query.trim().length < 3 ? "Digite pelo menos 3 letras ou um CEP." : "Nenhum resultado encontrado.";
}

function useLimpezaAoTrocarChave(
  resetKey: PropsDaBusca["resetKey"],
  estado: EstadoDaBusca,
  cepControllerRef: ReturnType<typeof useConsultaDeCep>["cepControllerRef"],
) {
  const { setQuery, setOpen, setActiveIndex, setFeedback, setSelectedLocation, sessionTokenRef } = estado;
  const { setPlacePredictions } = estado.previsoes;
  useEffect(() => {
    setQuery("");
    setOpen(false);
    setActiveIndex(-1);
    setFeedback(null);
    setPlacePredictions([]);
    setSelectedLocation(null);
    sessionTokenRef.current = null;
    cepControllerRef.current?.abort();
  }, [resetKey, cepControllerRef, sessionTokenRef, setActiveIndex, setFeedback, setOpen, setPlacePredictions, setQuery, setSelectedLocation]);
}

export function useBuscaTerritorial(props: PropsDaBusca) {
  const { disabled, resetKey, onMunicipalitySelect, onClear } = props;
  const estado = useEstadoDaBusca(props.municipalities);
  const { query, setQuery, setOpen, activeIndex, setActiveIndex, setFeedback, setSelectedLocation } = estado;
  const { sessionTokenRef, resultItems, completeCep, cepQuery } = estado;
  const { setPlacePredictions, setPlacesStatus } = estado.previsoes;
  const { cepLoading, searchCep, cepControllerRef } = useConsultaDeCep(estado, props);
  const { placeLoading, selectPlace } = useEscolhaDeLugar(estado, props);
  useLimpezaAoTrocarChave(resetKey, estado, cepControllerRef);

  const selectMunicipality = useCallback(
    (municipality: MunicipalitySearchOption) => {
      setQuery(municipality.name);
      setOpen(false);
      setPlacePredictions([]);
      setSelectedLocation(null);
      sessionTokenRef.current = null;
      onMunicipalitySelect(municipality, "municipality");
      setFeedback({ tone: "success", message: `${municipality.name} selecionado no mapa.` });
    },
    [onMunicipalitySelect, sessionTokenRef, setFeedback, setOpen, setPlacePredictions, setQuery, setSelectedLocation],
  );

  const selectResult = useCallback(
    (item: ResultItem) => {
      if (item.type === "municipality") selectMunicipality(item.municipality);
      else if (item.type === "cep") void searchCep(item.digits);
      else void selectPlace(item.prediction);
    },
    [searchCep, selectMunicipality, selectPlace],
  );

  const submitSearch = () => {
    if (disabled || cepLoading || placeLoading) return;
    if (completeCep) {
      void searchCep(getCepDigits(query));
      return;
    }
    const selectedResult = cepQuery ? null : (resultItems[activeIndex >= 0 ? activeIndex : 0] ?? null);
    if (selectedResult) {
      selectResult(selectedResult);
      return;
    }
    setFeedback({ tone: "error", message: mensagemSemResultado(query, cepQuery) });
    setOpen(false);
  };

  const clearSearch = () => {
    cepControllerRef.current?.abort();
    setQuery("");
    setOpen(false);
    setActiveIndex(-1);
    setFeedback(null);
    setPlacePredictions([]);
    setSelectedLocation(null);
    setPlacesStatus("idle");
    sessionTokenRef.current = null;
    onClear();
  };

  return { ...estado, showDropdown: listaVisivel(estado), busy: cepLoading || placeLoading, selectResult, submitSearch, clearSearch };
}

export type BuscaTerritorial = ReturnType<typeof useBuscaTerritorial>;
