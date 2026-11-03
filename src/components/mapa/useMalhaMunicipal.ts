/**
 * Carrega e valida a malha municipal do IBGE no `map.data` e registra os
 * ouvintes de ponteiro. Carrega uma vez por mapa: modo recorte e clique atuais
 * são lidos por ref, para trocar de modo não refazer o download da malha.
 */
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { MUNICIPAL_MESH_URL, MUNICIPALITIES_URL } from "../../config/map";
import type { MunicipalitySelection } from "../../types/electorate";
import type { MapExportShape } from "../../utils/mapExport/index.ts";
import {
  electorateData,
  getMunicipality,
  type GeoJsonFeatureCollection,
  type MunicipalityApiItem,
} from "./dadosTerritoriais";
import { extractExportShapes, getFeatureCode } from "./geometria";
import type { StoreDeHover } from "./hoverStore";

async function baixarMalha(signal: AbortSignal) {
  const [meshResponse, municipalitiesResponse] = await Promise.all([
    fetch(MUNICIPAL_MESH_URL, { signal }),
    fetch(MUNICIPALITIES_URL, { signal }),
  ]);

  if (!meshResponse.ok || !municipalitiesResponse.ok) {
    throw new Error("O IBGE não respondeu como esperado.");
  }

  const mesh = (await meshResponse.json()) as GeoJsonFeatureCollection;
  const municipalities = (await municipalitiesResponse.json()) as MunicipalityApiItem[];
  return { mesh, municipalities };
}

function nomearFeatures(mesh: GeoJsonFeatureCollection, municipalities: MunicipalityApiItem[]) {
  const namesById = new Map(
    municipalities.map((municipality) => [String(municipality.id), municipality.nome]),
  );

  mesh.features.forEach((feature) => {
    const code = String(feature.properties?.codarea ?? feature.id ?? "");
    feature.properties = {
      ...feature.properties,
      codigo: code,
      nome:
        namesById.get(code) ??
        electorateData.municipalities[code]?.name ??
        `Município ${code}`,
    };
  });
}

function validarCobertura(features: google.maps.Data.Feature[]) {
  const mapCodes = new Set(features.map(getFeatureCode));
  const missingElectorate = Object.keys(electorateData.municipalities).filter(
    (code) => !mapCodes.has(code),
  );

  if (
    features.length !== electorateData.metadata.municipalityCount ||
    missingElectorate.length > 0
  ) {
    throw new Error(
      `Cobertura geográfica incompleta: ${features.length} polígonos e ` +
        `${missingElectorate.length} municípios eleitorais sem polígono.`,
    );
  }
}

type OuvintesDoPonteiro = {
  hover: StoreDeHover<MunicipalitySelection | null>;
  modoRecorteRef: MutableRefObject<boolean>;
  aoClicarRef: MutableRefObject<(feature: google.maps.Data.Feature, modoRecorte: boolean) => void>;
};

function ouvirPonteiro(map: google.maps.Map, { hover, modoRecorteRef, aoClicarRef }: OuvintesDoPonteiro) {
  const dataLayer = map.data;
  const mouseOverListener = dataLayer.addListener(
    "mouseover",
    (event: google.maps.Data.MouseEvent) => {
      hover.definir(getMunicipality(event.feature));
      map.getDiv().style.cursor = modoRecorteRef.current ? "copy" : "pointer";
    },
  );

  const mouseOutListener = dataLayer.addListener("mouseout", () => {
    hover.definir(null);
    map.getDiv().style.cursor = "";
  });

  const clickListener = dataLayer.addListener(
    "click",
    (event: google.maps.Data.MouseEvent) => {
      aoClicarRef.current(event.feature, modoRecorteRef.current);
    },
  );
  return [mouseOverListener, mouseOutListener, clickListener];
}

function useRefsDoPonteiro(
  modoRecorte: boolean,
  aoClicarFeature: OuvintesDoPonteiro["aoClicarRef"]["current"],
) {
  const modoRecorteRef = useRef(modoRecorte);
  const aoClicarRef = useRef(aoClicarFeature);
  useEffect(() => {
    modoRecorteRef.current = modoRecorte;
    aoClicarRef.current = aoClicarFeature;
  }, [aoClicarFeature, modoRecorte]);
  return { modoRecorteRef, aoClicarRef };
}

export function useMalhaMunicipal({
  map,
  featureByCodeRef,
  hover,
  modoRecorte,
  aoClicarFeature,
}: {
  map: google.maps.Map | null;
  featureByCodeRef: MutableRefObject<Map<string, google.maps.Data.Feature>>;
  hover: StoreDeHover<MunicipalitySelection | null>;
  modoRecorte: boolean;
  aoClicarFeature: (feature: google.maps.Data.Feature, modoRecorte: boolean) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mapShapes, setMapShapes] = useState<MapExportShape[] | null>(null);
  const { modoRecorteRef, aoClicarRef } = useRefsDoPonteiro(modoRecorte, aoClicarFeature);

  useEffect(() => {
    if (!map) return;

    const controller = new AbortController();
    const dataLayer = map.data;

    const clearLayer = () => {
      dataLayer.forEach((feature) => dataLayer.remove(feature));
      featureByCodeRef.current.clear();
      setMapShapes(null);
    };

    clearLayer();
    setLoading(true);
    setError(null);

    const loadMunicipalities = async () => {
      try {
        const { mesh, municipalities } = await baixarMalha(controller.signal);
        if (controller.signal.aborted) return;
        nomearFeatures(mesh, municipalities);
        const features = dataLayer.addGeoJson(mesh);
        validarCobertura(features);
        featureByCodeRef.current = new Map(
          features.map((feature) => [getFeatureCode(feature), feature]),
        );
        setMapShapes(extractExportShapes(features));
        setLoading(false);
      } catch (loadError) {
        if (controller.signal.aborted) return;

        console.error(loadError);
        clearLayer();
        setError("Não foi possível carregar e validar a malha municipal.");
        setLoading(false);
      }
    };

    void loadMunicipalities();
    const ouvintes = ouvirPonteiro(map, { hover, modoRecorteRef, aoClicarRef });

    return () => {
      controller.abort();
      ouvintes.forEach((ouvinte) => ouvinte.remove());
      map.getDiv().style.cursor = "";
      clearLayer();
    };
  }, [aoClicarRef, featureByCodeRef, hover, map, modoRecorteRef]);

  return useMemo(() => ({ loading, error, mapShapes }), [error, loading, mapShapes]);
}
