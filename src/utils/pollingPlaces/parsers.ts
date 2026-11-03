/**
 * Leitura defensiva dos arquivos de locais e de votos: o que não casa com o
 * contrato vira `null` e a camada informa que o dado não foi gerado.
 *
 * - Coordenada ausente é `null`, jamais 0 (0,0 fica no Golfo da Guiné).
 * - Local sem id ou com código IBGE fora do formato fica de fora; nos votos, só os
 *   números finitos de cada sigla, e local que não é objeto fica de fora.
 * - Dataset pendente = existe, mas sem conteúdo gerado pelo ETL.
 */
import type { PollingPlace, PollingPlacesDataset, PollingVotesDataset } from "../../types/pollingPlaces";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toFiniteNumber(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function toCoordinate(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function toText(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function optionalText(value: unknown) {
  return typeof value === "string" ? value : undefined;
}

function optionalNumber(value: unknown) {
  return typeof value === "number" ? value : undefined;
}

function parsePlace(item: unknown): PollingPlace | null {
  if (!isRecord(item)) return null;
  const id = toText(item.id);
  const ibgeCode = toText(item.ibgeCode);
  if (!id || !/^\d{7}$/.test(ibgeCode)) return null;
  const neighborhood = toText(item.neighborhood, "Bairro não informado");
  return {
    id,
    ibgeCode,
    municipalityName: toText(item.municipalityName, `Município ${ibgeCode}`),
    zone: toFiniteNumber(item.zone, 0),
    localCode: toFiniteNumber(item.localCode, 0),
    name: toText(item.name, `Local ${id}`),
    address: toText(item.address),
    neighborhood: neighborhood || "Bairro não informado",
    neighborhoodKey: toText(item.neighborhoodKey),
    cep: toText(item.cep),
    latitude: toCoordinate(item.latitude),
    longitude: toCoordinate(item.longitude),
    sectionCount: toFiniteNumber(item.sectionCount, 0),
    electorate: toFiniteNumber(item.electorate, 0),
  };
}

export function parsePollingPlacesDataset(
  value: unknown,
): PollingPlacesDataset | null {
  if (!isRecord(value) || !Array.isArray(value.places)) return null;
  const metadataRaw = isRecord(value.metadata) ? value.metadata : {};
  const places = value.places
    .map(parsePlace)
    .filter((place): place is PollingPlace => place !== null);
  return {
    metadata: {
      schemaVersion: toFiniteNumber(metadataRaw.schemaVersion, 1),
      status: optionalText(metadataRaw.status),
      state: optionalText(metadataRaw.state),
      placeCount: toFiniteNumber(metadataRaw.placeCount, places.length),
      geocodedPlaceCount: optionalNumber(metadataRaw.geocodedPlaceCount),
      municipalityCount: optionalNumber(metadataRaw.municipalityCount),
      generatedAt: optionalText(metadataRaw.generatedAt),
      source: optionalText(metadataRaw.source),
      sourceUrl: optionalText(metadataRaw.sourceUrl),
      note: optionalText(metadataRaw.note),
    },
    places,
  };
}

function parseVotesByPlace(raw: Record<string, unknown>) {
  const votes: Record<string, Record<string, number>> = {};
  for (const [placeId, byParty] of Object.entries(raw)) {
    if (!isRecord(byParty)) continue;
    const parsed: Record<string, number> = {};
    for (const [party, amount] of Object.entries(byParty)) {
      if (typeof amount === "number" && Number.isFinite(amount)) parsed[party] = amount;
    }
    votes[placeId] = parsed;
  }
  return votes;
}

export function parsePollingVotesDataset(
  value: unknown,
): PollingVotesDataset | null {
  if (!isRecord(value) || !isRecord(value.votes)) return null;
  const metadataRaw = isRecord(value.metadata) ? value.metadata : {};
  return {
    metadata: {
      schemaVersion: toFiniteNumber(metadataRaw.schemaVersion, 1),
      contestId: toText(metadataRaw.contestId),
      electionYear: optionalNumber(metadataRaw.electionYear),
      round: optionalNumber(metadataRaw.round),
      officeCode: optionalNumber(metadataRaw.officeCode),
      officeName: optionalText(metadataRaw.officeName),
      placeCount: optionalNumber(metadataRaw.placeCount),
      generatedAt: optionalText(metadataRaw.generatedAt),
      source: optionalText(metadataRaw.source),
    },
    votes: parseVotesByPlace(value.votes),
  };
}

export function isPollingPlacesDatasetPending(
  dataset: PollingPlacesDataset | null,
) {
  return !dataset || dataset.places.length === 0;
}
