/** Tipos da busca territorial e rótulos dos resultados do Google Places. */
import type { MunicipalitySearchOption, TerritorialLocationKind } from "../../types/search";

export type Feedback = {
  tone: "success" | "error" | "info";
  message: string;
};

export type ResultItem =
  | {
      key: string;
      type: "municipality";
      municipality: MunicipalitySearchOption;
    }
  | {
      key: string;
      type: "cep";
      digits: string;
    }
  | {
      key: string;
      type: "place";
      prediction: google.maps.places.PlacePrediction;
    };

export type PlacesStatus = "idle" | "loading" | "ready" | "error";

export function getPlaceTitle(prediction: google.maps.places.PlacePrediction) {
  return prediction.mainText?.text ?? prediction.text.text;
}

export function getPlaceSubtitle(prediction: google.maps.places.PlacePrediction) {
  return prediction.secondaryText?.text ?? "Resultado do Google Places";
}

export function getPredictionTypes(prediction: google.maps.places.PlacePrediction) {
  return (prediction as google.maps.places.PlacePrediction & { types?: string[] }).types ?? [];
}

const ROTULO_DO_TIPO: Partial<Record<TerritorialLocationKind, string>> = {
  cep: "CEP",
  neighborhood: "Bairro",
  address: "Endereço",
};

export function getLocationKindLabel(kind: TerritorialLocationKind) {
  return ROTULO_DO_TIPO[kind] ?? "Lugar";
}

const TIPOS_DE_ENDERECO = ["street_address", "route", "intersection", "premise"];

export function getPredictionKindLabel(prediction: google.maps.places.PlacePrediction) {
  const types = getPredictionTypes(prediction);
  if (
    types.some(
      (type) => type === "neighborhood" || type === "sublocality" || type.startsWith("sublocality_level_"),
    )
  ) {
    return "Bairro";
  }
  if (types.some((type) => TIPOS_DE_ENDERECO.includes(type))) return "Endereço";
  if (types.includes("locality")) return "Município";
  return "Lugar";
}
