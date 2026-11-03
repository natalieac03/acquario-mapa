/**
 * Dados do mapa derivados dos snapshots, calculados uma vez por carga do
 * módulo (não a cada render): perfil territorial, pleitos do espectro, índice
 * de eleitorado e opções de busca.
 *
 * - O índice de eleitorado é o denominador da camada "candidato"; é null com
 *   snapshot placeholder, e null desliga a métrica de taxa inteira em vez de
 *   deixar 246 municípios sem valor.
 * - Trajetória não gerada: a camada dela não é oferecida (mesma checagem do
 *   painel). Histórico do TSE não gerado: a camada de eleições fica indisponível
 *   (sem legenda, pintura nem ativação) e o resto do app segue.
 */
import {
  ageStructureDataset,
  candidateDataset,
  electionDataset,
  electorateDataset,
  literacyDataset,
  partySpectrumRegistry,
  partyVotesDataset,
  socioeconomicDataset,
} from "../../data";
import type { MunicipalitySelection } from "../../types/electorate";
import type { MunicipalitySearchOption } from "../../types/search";
import { buildElectorateIndex, isCandidatePendente } from "../../utils/candidate";
import { isElectionDatasetPendente } from "../../utils/elections/index.ts";
import { buildTerritorialDataset } from "../../utils/socioeconomic";
import { buildPartySpectrumIndex, buildSpectrumContests } from "../../utils/spectrum/index.ts";
import { getFeatureCode } from "./geometria";

export const electorateData = buildTerritorialDataset(
  electorateDataset,
  socioeconomicDataset,
  ageStructureDataset,
  literacyDataset,
);
export const electionData = electionDataset;
export const candidateData = candidateDataset;
export const candidateElectorateIndex = buildElectorateIndex(
  electorateDataset,
);
export const candidatePendente = isCandidatePendente(candidateData);
export const electionPendente = isElectionDatasetPendente(electionData);
export const spectrumRegistry = partySpectrumRegistry;
export const spectrumIndex = buildPartySpectrumIndex(spectrumRegistry);
export const spectrumContests = buildSpectrumContests(
  electionData,
  partyVotesDataset,
  spectrumRegistry,
);
export const validMunicipalityIds = new Set(
  Object.keys(electorateData.municipalities),
);
export const municipalitySearchOptions: MunicipalitySearchOption[] = Object.values(
  electorateData.municipalities,
)
  .map((municipality) => ({
    id: municipality.ibgeCode,
    name: municipality.name,
    electorate: municipality.electorate,
  }))
  .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
export const municipalitySearchById = new Map(
  municipalitySearchOptions.map((municipality) => [
    municipality.id,
    municipality,
  ]),
);

export type MunicipalityApiItem = {
  id: number;
  nome: string;
};

export type GeoJsonFeature = {
  id?: string | number;
  properties?: Record<string, unknown>;
};

export type GeoJsonFeatureCollection = {
  type: "FeatureCollection";
  features: GeoJsonFeature[];
};

export function getMunicipality(
  feature: google.maps.Data.Feature,
): MunicipalitySelection {
  const id = getFeatureCode(feature);
  const metrics = electorateData.municipalities[id] ?? null;
  const name = String(
    feature.getProperty("nome") ?? metrics?.name ?? `Município ${id}`,
  );

  return { id, name, metrics };
}
