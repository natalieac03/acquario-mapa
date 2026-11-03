/**
 * Resolução do que foi escolhido na busca em local no mapa; devolve o local e a frase
 * de sucesso, ou a frase de erro, sem exceção (falha de CEP sai como CepLookupError).
 *
 * - CEP: posição pela Geocoding API, restrita ao estado; sem a API (ou sem
 *   resultado dentro do estado) o CEP ainda abre a região, só sem marcador.
 * - Endereço do estado: pelo componente de UF; sem ele, pela caixa do estado.
 * - Google Places: só lugares do estado, ligados a um município.
 */
import { ESTADO } from "../../config/estado.ts";
import { LIMITES_DO_ESTADO } from "../../config/map";
import { CepLookupError, lookupCep } from "../../services/cep";
import type {
  MunicipalitySearchOption,
  PlaceSearchResolution,
  PlaceSearchTarget,
  SelectedTerritorialLocation,
} from "../../types/search";
import {
  buildCepLocationLabel,
  classifyTerritorialPlace,
  extractTerritorialAddressParts,
  formatCep,
  getCepDigits,
  isInsideStateBoundingBox,
  isStateAddress,
  resolveMunicipalityFromAddress,
} from "../../utils/search";
import { getLocationKindLabel, getPlaceSubtitle, getPlaceTitle, getPredictionTypes } from "./tipos.ts";

type AoEscolherLugar = (target: PlaceSearchTarget) => PlaceSearchResolution;

export type Localizacao =
  | { local: SelectedTerritorialLocation; query: string; mensagem: string }
  | { erro: string };

type Coordenadas = {
  position: google.maps.LatLngLiteral | null;
  viewport: google.maps.LatLngBounds | null;
  preciso: boolean;
};

function pontoDe(location: google.maps.LatLng) {
  return { lat: location.lat(), lng: location.lng() };
}

async function geocodificarCep(
  carregarGeocoding: () => Promise<google.maps.GeocodingLibrary>,
  endereco: string,
  cep: string,
): Promise<Coordenadas> {
  try {
    const geocoding = await carregarGeocoding();
    const geocoder = new geocoding.Geocoder();
    const response = await geocoder.geocode({
      address: endereco,
      bounds: LIMITES_DO_ESTADO,
      componentRestrictions: { country: "BR", postalCode: getCepDigits(cep) },
      region: "BR",
    });
    const geocoded = response.results.find((item) => isInsideStateBoundingBox(pontoDe(item.geometry.location)));
    if (!geocoded) return { position: null, viewport: null, preciso: false };
    return { position: pontoDe(geocoded.geometry.location), viewport: geocoded.geometry.viewport, preciso: true };
  } catch (error) {
    console.warn("CEP encontrado, mas a Geocoding API não retornou coordenadas.", error);
    return { position: null, viewport: null, preciso: false };
  }
}

export async function localizarCep(
  digits: string,
  signal: AbortSignal,
  contexto: {
    municipalities: MunicipalitySearchOption[];
    carregarGeocoding: () => Promise<google.maps.GeocodingLibrary>;
    onPlaceSelect: AoEscolherLugar;
  },
) {
  const result = await lookupCep(digits, signal);
  const municipality = contexto.municipalities.find((item) => item.id === result.ibge);
  if (!municipality) {
    throw new CepLookupError("O município do CEP não está na malha carregada.", "INVALID_RESPONSE");
  }
  const labels = buildCepLocationLabel(result);
  const { position, viewport, preciso } = await geocodificarCep(contexto.carregarGeocoding, labels.address, result.cep);
  const cep = formatCep(result.cep);
  const target: PlaceSearchTarget = {
    kind: "cep",
    title: labels.title,
    address: labels.address,
    position,
    viewport,
    municipalityId: municipality.id,
    cep,
    neighborhood: result.bairro || null,
    street: result.logradouro || null,
  };
  const resolution = contexto.onPlaceSelect(target);
  if (resolution.error || !resolution.municipality) {
    throw new CepLookupError(resolution.error ?? "Não foi possível abrir a região deste CEP.", "INVALID_RESPONSE");
  }
  return {
    query: [labels.title, cep].filter(Boolean).join(" — "),
    local: { ...target, municipalityId: resolution.municipality.id, municipalityName: resolution.municipality.name },
    mensagem: preciso
      ? `CEP ${cep} selecionado${result.bairro ? ` no bairro ${result.bairro}` : ""}.`
      : `CEP ${cep} selecionado. Ative a Geocoding API para posicionar o marcador exato.`,
  };
}

function dentroDoEstado(components: google.maps.places.AddressComponent[], position: google.maps.LatLngLiteral) {
  const doEstado = isStateAddress(components);
  return doEstado === true || (doEstado !== false && isInsideStateBoundingBox(position));
}

export async function localizarLugar(
  prediction: google.maps.places.PlacePrediction,
  municipalities: MunicipalitySearchOption[],
  onPlaceSelect: AoEscolherLugar,
): Promise<Localizacao> {
  const { place } = await prediction.toPlace().fetchFields({
    fields: ["addressComponents", "displayName", "formattedAddress", "location", "types", "viewport"],
  });
  if (!place.location) throw new Error("O Google não retornou as coordenadas deste local.");

  const position = pontoDe(place.location);
  const components = place.addressComponents ?? [];
  if (!dentroDoEstado(components, position)) return { erro: `Esta busca cobre apenas ${ESTADO.nome}.` };

  const title = place.displayName ?? getPlaceTitle(prediction);
  const address = place.formattedAddress ?? getPlaceSubtitle(prediction);
  const addressParts = extractTerritorialAddressParts(components);
  const kind = classifyTerritorialPlace(place.types ?? getPredictionTypes(prediction), addressParts);
  const municipality = resolveMunicipalityFromAddress(components, title, municipalities);
  const partes = { cep: addressParts.cep, neighborhood: addressParts.neighborhood, street: addressParts.street };
  const resolution = onPlaceSelect({
    kind,
    title,
    address,
    position,
    viewport: place.viewport ?? null,
    municipalityId: municipality?.id ?? null,
    ...partes,
  });
  if (resolution.error || !resolution.municipality) {
    return {
      erro: resolution.error ?? `Não foi possível relacionar este local a um município ${ESTADO.de}.`,
    };
  }
  const { id: municipalityId, name: municipalityName } = resolution.municipality;
  return {
    local: { kind, title, address, position, municipalityId, municipalityName, ...partes },
    query: title,
    mensagem: `${getLocationKindLabel(kind)} ${title} selecionado em ${municipalityName}.`,
  };
}
