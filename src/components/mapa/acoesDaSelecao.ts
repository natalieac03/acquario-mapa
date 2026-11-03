/**
 * Ações de seleção do mapa: foco num município (com enquadramento), limpeza,
 * reinício, busca por município/lugar/CEP e clique no mapa.
 *
 * - Zoom máximo do enquadramento é 12: município pequeno aparece como
 *   município, não como ponto; o fitBounds ajusta livre até esse teto.
 * - Município do lugar: pelo código ou pelo polígono que contém o ponto.
 * - Bairro/prefixo de CEP do filtro de cadastros saem dos próprios registros
 *   (normalizados em buildRegistrationModel), não dos clusters truncados por
 *   privacidade: "Cidade Baixa" do ViaCEP casa com "CIDADE BAIXA".
 * - Clique no mapa: no modo recorte alterna o município no recorte; fora dele
 *   abre o município (na camada de locais, recorta o painel nele). A origem da
 *   seleção segue a camada ativa.
 */
import type { Dispatch, MutableRefObject } from "react";
import { useCallback } from "react";
import { ESTADO } from "../../config/estado.ts";
import { CENTRO_DO_ESTADO } from "../../config/map";
import type { MunicipalitySelection } from "../../types/electorate";
import type { MunicipalitySearchOption, PlaceSearchResolution, PlaceSearchTarget } from "../../types/search";
import type { MapLayerId, SelectionSource } from "../../types/workspace";
import type { AcaoDaSelecao, ValorCadastros, ValorSelecao } from "./contextos";
import { getMunicipality, municipalitySearchById } from "./dadosTerritoriais";
import {
  centerInVisibleArea,
  clampZoomKeepingFocus,
  geometryContainsPoint,
  getFeatureBounds,
  getFeatureCode,
  getMapPadding,
} from "./geometria";
import type { criarStoreDeHover } from "./hoverStore";

type Hover = ReturnType<typeof criarStoreDeHover<MunicipalitySelection | null>>;

export function useFocoNoMapa(
  map: google.maps.Map | null,
  hover: Hover,
  setSelectionMapMode: (ligado: boolean) => void,
  despachar: Dispatch<AcaoDaSelecao>,
) {
  const focusFeature = useCallback<ValorSelecao["focusFeature"]>(
    (feature, source, position, viewport) => {
      if (!map) return;
      setSelectionMapMode(false);
      despachar({ tipo: "selecionar", municipio: getMunicipality(feature), fonte: source, em: Date.now() });
      hover.definir(null);

      if (position) {
        if (viewport && !viewport.isEmpty()) {
          map.fitBounds(viewport, getMapPadding());
          clampZoomKeepingFocus(map, viewport.getCenter(), 16);
        } else {
          centerInVisibleArea(map, position, 14);
        }
        return;
      }

      const bounds = getFeatureBounds(feature);
      if (bounds.isEmpty()) return;
      map.fitBounds(bounds, getMapPadding());
      clampZoomKeepingFocus(map, bounds.getCenter(), 12);
    },
    [despachar, hover, map, setSelectionMapMode],
  );

  const clearMapSelection = useCallback(() => {
    if (!map) return;
    despachar({ tipo: "limpar" });
    hover.definir(null);
    centerInVisibleArea(map, CENTRO_DO_ESTADO, 6);
  }, [despachar, hover, map]);

  const resetMap = useCallback(() => {
    clearMapSelection();
    despachar({ tipo: "reiniciarBusca" });
  }, [clearMapSelection, despachar]);

  return { focusFeature, clearMapSelection, resetMap };
}

type Referencias = {
  featureByCodeRef: MutableRefObject<Map<string, google.maps.Data.Feature>>;
  camadaRef: MutableRefObject<MapLayerId>;
  pollingMunicipioRef: MutableRefObject<(id: string | null) => void>;
};

type Despacho = Dispatch<AcaoDaSelecao>;
type Foco = ValorSelecao["focusFeature"];
type AnaliseDeCadastros = ValorCadastros["registrationAnalysis"];

function featureDoLugar(
  target: PlaceSearchTarget,
  featureByCode: Map<string, google.maps.Data.Feature>,
) {
  let feature = target.municipalityId ? featureByCode.get(target.municipalityId) : undefined;
  const ponto = target.position;
  if (!feature && ponto) {
    feature = Array.from(featureByCode.values()).find((candidate) => {
      const geometry = candidate.getGeometry();
      return geometry ? geometryContainsPoint(geometry, ponto) : false;
    });
  }
  return feature;
}

function geografiaDoLugar(target: PlaceSearchTarget): [string | null, string | null] {
  const cepPrefix = (target.cep ?? "").replace(/\D/g, "").slice(0, 5);
  const neighborhood = target.neighborhood?.trim() ?? "";
  return [neighborhood || null, /^\d{5}$/.test(cepPrefix) ? cepPrefix : null];
}

const FONTE_DO_CLIQUE: Partial<Record<MapLayerId, SelectionSource>> = {
  registration: "registration",
  polling: "polling",
};

function useBuscaDeLugar(
  { featureByCodeRef, camadaRef }: Referencias,
  focusFeature: Foco,
  registrationAnalysis: AnaliseDeCadastros,
  despachar: Despacho,
) {
  return useCallback(
    (target: PlaceSearchTarget): PlaceSearchResolution => {
      const feature = featureDoLugar(target, featureByCodeRef.current);
      const ponto = target.position;
      if (!feature) {
        return {
          municipality: null,
          error: `O local não pertence a um município coberto pela malha ${ESTADO.de}.`,
        };
      }
      const municipality = municipalitySearchById.get(getFeatureCode(feature));
      if (!municipality) {
        return {
          municipality: null,
          error: "O local não possui dados eleitorais municipais associados.",
        };
      }
      despachar({
        tipo: "marcarBusca",
        marcador: ponto
          ? { kind: target.kind, title: target.title, address: target.address, position: ponto }
          : null,
        local: { ...target, municipalityId: municipality.id, municipalityName: municipality.name },
      });
      if (camadaRef.current === "registration") {
        registrationAnalysis.setGeography(municipality.id, ...geografiaDoLugar(target));
      }
      focusFeature(
        feature,
        target.kind === "cep" ? "cep" : "place",
        ponto ?? undefined,
        target.viewport,
      );
      return { municipality, error: null };
    },
    [camadaRef, despachar, featureByCodeRef, focusFeature, registrationAnalysis],
  );
}

function useCliqueNoMapa(
  { camadaRef, pollingMunicipioRef }: Referencias,
  focusFeature: Foco,
  { despachar, hover, territorialSelection }: Interacao,
) {
  return useCallback(
    (feature: google.maps.Data.Feature, modoRecorte: boolean) => {
      if (modoRecorte) {
        territorialSelection.toggleId(getFeatureCode(feature));
        hover.definir(getMunicipality(feature));
        return;
      }
      despachar({ tipo: "marcarBusca", marcador: null, local: null });
      despachar({ tipo: "reiniciarBusca" });
      if (camadaRef.current === "polling") {
        pollingMunicipioRef.current(getFeatureCode(feature));
      }
      focusFeature(feature, FONTE_DO_CLIQUE[camadaRef.current] ?? "map");
    },
    [camadaRef, despachar, focusFeature, hover, pollingMunicipioRef, territorialSelection],
  );
}

type Interacao = {
  despachar: Despacho;
  hover: Hover;
  territorialSelection: ValorSelecao["territorialSelection"];
};

export function useBuscasNoMapa(
  referencias: Referencias,
  focusFeature: Foco,
  registrationAnalysis: AnaliseDeCadastros,
  interacao: Interacao,
) {
  const { featureByCodeRef, camadaRef, pollingMunicipioRef } = referencias;
  const { despachar } = interacao;
  const handleMunicipalitySearch = useCallback(
    (municipality: MunicipalitySearchOption, source: "municipality" | "cep") => {
      const feature = featureByCodeRef.current.get(municipality.id);
      if (!feature) return;
      despachar({ tipo: "marcarBusca", marcador: null, local: null });
      if (camadaRef.current === "registration") {
        registrationAnalysis.setGeography(municipality.id);
      }
      if (camadaRef.current === "polling") {
        pollingMunicipioRef.current(municipality.id);
      }
      focusFeature(feature, source);
    },
    [camadaRef, despachar, featureByCodeRef, focusFeature, pollingMunicipioRef, registrationAnalysis],
  );

  const handlePlaceSearch = useBuscaDeLugar(referencias, focusFeature, registrationAnalysis, despachar);

  const handlePanelSelection = useCallback<ValorSelecao["handlePanelSelection"]>(
    (id, source = "workspace") => {
      const feature = featureByCodeRef.current.get(id);
      if (!feature) return;
      despachar({ tipo: "marcarBusca", marcador: null, local: null });
      despachar({ tipo: "reiniciarBusca" });
      focusFeature(feature, source);
    },
    [despachar, featureByCodeRef, focusFeature],
  );

  const aoClicarFeature = useCliqueNoMapa(referencias, focusFeature, interacao);

  return { handleMunicipalitySearch, handlePlaceSearch, handlePanelSelection, aoClicarFeature };
}
