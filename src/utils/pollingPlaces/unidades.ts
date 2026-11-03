/**
 * Unidades da camada: locais de votação, bairros e agregados municipais.
 *
 * - Bairro soma os VOTOS dos seus locais antes de calcular o índice (média
 *   ponderada de verdade, como em selection.ts; jamais média de médias). A chave
 *   carrega o IBGE, então ou todos os locais estão na disputa dela ou nenhum: o
 *   null só sobrevive se nenhum local do bairro entrou na conta.
 * - Centroide do bairro só com os locais COM coordenada; sem nenhum geocodificado
 *   não vira bolha, mas segue no ranking e no CSV.
 * - O agregado municipal é sempre sobre TODOS os locais, em ordem alfabética; a
 *   faixa fica para depois, porque na medida dela os cortes saem por quantil dos
 *   PRÓPRIOS totais municipais, que só existem depois desta volta.
 */
import type { AnalysisBand } from "../../types/analysis";
import type { PollingMunicipalityAggregate, PollingPlace, PollingUnit } from "../../types/pollingPlaces";
import { getPollingNeighborhoodKey } from "./configuracao.ts";
import { mostFrequentSpelling } from "./contagem.ts";
import {
  medirVotos,
  somarVotosPorSigla,
  valorDaMetrica,
  votosDaCandidataNoLocal,
  votosPorMilOuNulo,
  type Medicao,
} from "./medicao.ts";

function temCoordenada(place: PollingPlace) {
  return place.latitude !== null && place.longitude !== null;
}

function somarVotosDaCandidata(atual: number | null, noLocal: number | null) {
  return noLocal === null ? atual : (atual ?? 0) + noLocal;
}

export function unidadesDeLocal(medicao: Medicao, places: readonly PollingPlace[]): PollingUnit[] {
  return places.map((place) => {
    const measures = medirVotos(medicao, medicao.votesByPlace[place.id] ?? {});
    const candidateVotes = votosDaCandidataNoLocal(medicao, place.id, place.ibgeCode);
    return {
      id: place.id,
      kind: "place" as const,
      name: place.name,
      ibgeCode: place.ibgeCode,
      municipalityName: place.municipalityName,
      neighborhood: place.neighborhood,
      neighborhoodKey: getPollingNeighborhoodKey(place),
      address: place.address,
      zone: place.zone,
      latitude: place.latitude,
      longitude: place.longitude,
      electorate: place.electorate,
      sectionCount: place.sectionCount,
      placeCount: 1,
      mappedPlaceCount: temCoordenada(place) ? 1 : 0,
      ...measures,
      candidateVotes,
      candidateVotesPerThousand: votosPorMilOuNulo(candidateVotes, place.electorate),
      candidateInScope: candidateVotes !== null,
      value: valorDaMetrica(medicao, measures, { votos: candidateVotes, eleitorado: place.electorate }),
      band: 0 as AnalysisBand,
      rank: 0,
    };
  });
}

type GrupoDeBairro = {
  ibgeCode: string;
  municipalityName: string;
  neighborhoodKey: string;
  spellings: Array<{ value: string; weight: number }>;
  byParty: Record<string, number>;
  candidateVotes: number | null;
  electorate: number;
  sectionCount: number;
  placeCount: number;
  mappedPlaceCount: number;
  latitudeSum: number;
  longitudeSum: number;
};

function grupoDeBairroVazio(place: PollingPlace, neighborhoodKey: string): GrupoDeBairro {
  return {
    ibgeCode: place.ibgeCode,
    municipalityName: place.municipalityName,
    neighborhoodKey,
    spellings: [],
    byParty: {},
    candidateVotes: null,
    electorate: 0,
    sectionCount: 0,
    placeCount: 0,
    mappedPlaceCount: 0,
    latitudeSum: 0,
    longitudeSum: 0,
  };
}

function agruparBairros(medicao: Medicao, places: readonly PollingPlace[]) {
  const grupos = new Map<string, GrupoDeBairro>();
  for (const place of places) {
    const neighborhoodKey = getPollingNeighborhoodKey(place);
    const groupId = `${place.ibgeCode}|${neighborhoodKey}`;
    const group = grupos.get(groupId) ?? grupoDeBairroVazio(place, neighborhoodKey);
    group.spellings.push({ value: place.neighborhood, weight: place.electorate });
    group.electorate += place.electorate;
    group.sectionCount += place.sectionCount;
    group.placeCount += 1;
    if (place.latitude !== null && place.longitude !== null) {
      group.mappedPlaceCount += 1;
      group.latitudeSum += place.latitude;
      group.longitudeSum += place.longitude;
    }
    somarVotosPorSigla(group.byParty, medicao.votesByPlace[place.id] ?? {});
    group.candidateVotes = somarVotosDaCandidata(
      group.candidateVotes,
      votosDaCandidataNoLocal(medicao, place.id, place.ibgeCode),
    );
    grupos.set(groupId, group);
  }
  return grupos;
}

function unidadeDeBairro(medicao: Medicao, groupId: string, group: GrupoDeBairro): PollingUnit {
  const measures = medirVotos(medicao, group.byParty);
  const displayName = mostFrequentSpelling(group.spellings);
  const comCoordenada = group.mappedPlaceCount > 0;
  return {
    id: groupId,
    kind: "neighborhood" as const,
    name: displayName,
    ibgeCode: group.ibgeCode,
    municipalityName: group.municipalityName,
    neighborhood: displayName,
    neighborhoodKey: group.neighborhoodKey,
    address: "",
    zone: 0,
    latitude: comCoordenada ? group.latitudeSum / group.mappedPlaceCount : null,
    longitude: comCoordenada ? group.longitudeSum / group.mappedPlaceCount : null,
    electorate: group.electorate,
    sectionCount: group.sectionCount,
    placeCount: group.placeCount,
    mappedPlaceCount: group.mappedPlaceCount,
    ...measures,
    candidateVotes: group.candidateVotes,
    candidateVotesPerThousand: votosPorMilOuNulo(group.candidateVotes, group.electorate),
    candidateInScope: group.candidateVotes !== null,
    value: valorDaMetrica(medicao, measures, { votos: group.candidateVotes, eleitorado: group.electorate }),
    band: 0 as AnalysisBand,
    rank: 0,
  };
}

export function unidadesDeBairro(medicao: Medicao, places: readonly PollingPlace[]): PollingUnit[] {
  return [...agruparBairros(medicao, places).entries()].map(([groupId, group]) =>
    unidadeDeBairro(medicao, groupId, group),
  );
}

type GrupoMunicipal = {
  name: string;
  byParty: Record<string, number>;
  candidateVotes: number | null;
  electorate: number;
  placeCount: number;
  mappedPlaceCount: number;
};

function agruparMunicipios(medicao: Medicao, places: readonly PollingPlace[]) {
  const grupos = new Map<string, GrupoMunicipal>();
  for (const place of places) {
    const group = grupos.get(place.ibgeCode) ?? {
      name: place.municipalityName,
      byParty: {},
      candidateVotes: null,
      electorate: 0,
      placeCount: 0,
      mappedPlaceCount: 0,
    };
    group.electorate += place.electorate;
    group.placeCount += 1;
    if (temCoordenada(place)) group.mappedPlaceCount += 1;
    somarVotosPorSigla(group.byParty, medicao.votesByPlace[place.id] ?? {});
    group.candidateVotes = somarVotosDaCandidata(
      group.candidateVotes,
      votosDaCandidataNoLocal(medicao, place.id, place.ibgeCode),
    );
    grupos.set(place.ibgeCode, group);
  }
  return grupos;
}

export function agregadosMunicipais(medicao: Medicao, places: readonly PollingPlace[]) {
  const grupos = agruparMunicipios(medicao, places);
  const valores: PollingMunicipalityAggregate[] = [...grupos.entries()]
    .map(([ibgeCode, group]) => {
      const measures = medirVotos(medicao, group.byParty);
      return {
        ibgeCode,
        name: group.name,
        placeCount: group.placeCount,
        mappedPlaceCount: group.mappedPlaceCount,
        electorate: group.electorate,
        index: measures.index,
        totalVotes: measures.totalVotes,
        scoredVotes: measures.scoredVotes,
        coveragePct: measures.coveragePct,
        partyVotes: measures.partyVotes,
        partySharePct: measures.partySharePct,
        candidateVotes: group.candidateVotes,
        candidateVotesPerThousand: votosPorMilOuNulo(group.candidateVotes, group.electorate),
        candidateInScope: group.candidateVotes !== null,
        value: valorDaMetrica(medicao, measures, { votos: group.candidateVotes, eleitorado: group.electorate }),
        band: 0 as AnalysisBand,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const nomes = new Map([...grupos.entries()].map(([ibge, group]) => [ibge, group.name]));
  return { valores, nomes };
}
