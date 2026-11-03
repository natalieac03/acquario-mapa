/**
 * Sugestões do Google Places para o texto digitado (3+ letras, não CEP, lista aberta),
 * com espera de 350 ms entre teclas. A sessão de autocomplete agrupa as consultas até
 * a escolha de um resultado. A biblioteca do Maps é carregada uma vez por busca; se o
 * import falhar, o cache é limpo para a próxima tentativa recarregar em vez de
 * repetir o erro.
 */
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { LIMITES_DO_ESTADO } from "../../config/map";
import type { PlacesStatus } from "./tipos.ts";

function useBiblioteca<T>(carregar: () => Promise<T>) {
  const promessaRef = useRef<Promise<T> | null>(null);
  return useCallback(() => {
    promessaRef.current ??= carregar().catch((error: unknown) => {
      promessaRef.current = null;
      throw error;
    });
    return promessaRef.current;
  }, [carregar]);
}

const carregarPlaces = () => google.maps.importLibrary("places") as Promise<google.maps.PlacesLibrary>;
const carregarGeocoding = () => google.maps.importLibrary("geocoding") as Promise<google.maps.GeocodingLibrary>;

export function useBibliotecasDoGoogle() {
  return { places: useBiblioteca(carregarPlaces), geocoding: useBiblioteca(carregarGeocoding) };
}

async function buscarPrevisoes(
  places: google.maps.PlacesLibrary,
  input: string,
  sessionTokenRef: MutableRefObject<google.maps.places.AutocompleteSessionToken | null>,
) {
  sessionTokenRef.current ??= new places.AutocompleteSessionToken();
  const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
    input,
    includedRegionCodes: ["br"],
    language: "pt-BR",
    region: "br",
    locationRestriction: LIMITES_DO_ESTADO,
    sessionToken: sessionTokenRef.current,
  });
  return suggestions
    .map((suggestion) => suggestion.placePrediction)
    .filter((prediction): prediction is google.maps.places.PlacePrediction => prediction !== null)
    .slice(0, 6);
}

export function usePrevisoesDoGoogle(
  { query, cepQuery, open }: { query: string; cepQuery: boolean; open: boolean },
  carregarPlaces: () => Promise<google.maps.PlacesLibrary>,
  sessionTokenRef: MutableRefObject<google.maps.places.AutocompleteSessionToken | null>,
) {
  const [placesStatus, setPlacesStatus] = useState<PlacesStatus>("idle");
  const [placePredictions, setPlacePredictions] = useState<google.maps.places.PlacePrediction[]>([]);

  useEffect(() => {
    const trimmedQuery = query.trim();
    if (trimmedQuery.length < 3 || cepQuery || !open) {
      setPlacePredictions([]);
      setPlacesStatus("idle");
      return;
    }
    let cancelled = false;
    const loadPredictions = async () => {
      setPlacesStatus("loading");
      try {
        const places = await carregarPlaces();
        if (cancelled) return;
        const previsoes = await buscarPrevisoes(places, trimmedQuery, sessionTokenRef);
        if (cancelled) return;
        setPlacePredictions(previsoes);
        setPlacesStatus("ready");
      } catch (error) {
        if (cancelled) return;
        console.error("Google Places indisponível", error);
        setPlacePredictions([]);
        setPlacesStatus("error");
      }
    };
    const timer = window.setTimeout(() => void loadPredictions(), 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cepQuery, carregarPlaces, open, query, sessionTokenRef]);

  return { placesStatus, setPlacesStatus, placePredictions, setPlacePredictions };
}
