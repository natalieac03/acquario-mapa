/**
 * Resumo do recorte da camada de locais e a confiança do cruzamento.
 *
 * - Soma os votos das unidades ANTES do índice. Voto dela: soma dos locais na
 *   disputa (recorte inteiro fora da disputa = null, não 0); o denominador da taxa
 *   é só o eleitorado dos locais em que ela ESTAVA NA URNA.
 * - Locais sem coordenada são contados com o eleitorado deles.
 * - Locais que não casam são a medida de confiança: `places-<uf>.json` vem dos
 *   cadastros de 2022 e 2024, os pleitos dela vão até 2016 e o TSE renumera seções e
 *   locais. Local do mapa dela ausente do cadastro não vira bolha nem entra em soma,
 *   mas é contado e declarado; a contagem é sempre ESTADUAL (sem cadastro não há
 *   como saber a cidade).
 */
import type { PollingCandidateInfo, PollingModel, PollingPlace, PollingUnit } from "../../types/pollingPlaces";
import type { PartySpectrumRegistry } from "../../types/spectrum";
import { isMunicipalContest } from "../candidateStats/index.ts";
import { classifySpectrumBlock } from "../spectrum/index.ts";
import { STATE_LABEL } from "../state.ts";
import { canonicalPlaceId, getPollingCandidateContestLabel } from "./candidata.ts";
import {
  medirVotos,
  somarVotosPorSigla,
  votosDaCandidataNoLocal,
  votosPorMilOuNulo,
  type Medicao,
} from "./medicao.ts";

function semCoordenada(place: PollingPlace) {
  return place.latitude === null || place.longitude === null;
}

function votosDaCandidataNoRecorte(medicao: Medicao, places: readonly PollingPlace[]) {
  let votos: number | null = null;
  let eleitorado = 0;
  for (const place of places) {
    const votesHere = votosDaCandidataNoLocal(medicao, place.id, place.ibgeCode);
    if (votesHere === null) continue;
    votos = (votos ?? 0) + votesHere;
    eleitorado += place.electorate;
  }
  return { votos, eleitorado };
}

export function resumoDoRecorte(
  medicao: Medicao,
  entrada: {
    places: readonly PollingPlace[];
    registry: PartySpectrumRegistry;
    units: readonly PollingUnit[];
    neighborhoodCount: number;
  },
): PollingModel["summary"] {
  const { places, units } = entrada;
  const porSigla: Record<string, number> = {};
  for (const place of places) somarVotosPorSigla(porSigla, medicao.votesByPlace[place.id] ?? {});
  const medidas = medirVotos(medicao, porSigla);
  const candidata = votosDaCandidataNoRecorte(medicao, places);
  const semCoordenadas = places.filter(semCoordenada).length;
  return {
    index: medidas.index,
    block: medidas.index === null ? null : classifySpectrumBlock(medidas.index, entrada.registry),
    electorate: places.reduce((total, place) => total + place.electorate, 0),
    totalVotes: medidas.totalVotes,
    scoredVotes: medidas.scoredVotes,
    unscoredVotes: medidas.unscoredVotes,
    coveragePct: medidas.coveragePct,
    blockSharePct: medidas.blockSharePct,
    partyVotes: medidas.partyVotes,
    partySharePct: medidas.partySharePct,
    candidateVotes: candidata.votos,
    candidateVotesPerThousand: votosPorMilOuNulo(candidata.votos, candidata.eleitorado),
    candidateUnitsWithVotes: units.filter((unit) => (unit.candidateVotes ?? 0) > 0).length,
    candidateUnitsOutOfScope: units.filter((unit) => !unit.candidateInScope).length,
    placeCount: places.length,
    mappedPlaceCount: places.length - semCoordenadas,
    neighborhoodCount: entrada.neighborhoodCount,
    leadingPartyCode: medidas.leadingPartyCode,
  };
}

export function locaisSemCoordenada(places: readonly PollingPlace[]) {
  const sem = places.filter(semCoordenada);
  return {
    placesWithoutCoordinateCount: sem.length,
    electorateWithoutCoordinate: sem.reduce((total, place) => total + place.electorate, 0),
  };
}

function casamentoComOCadastro(medicao: Medicao, places: readonly PollingPlace[]) {
  const registryPlaceIds = new Set(places.map((place) => canonicalPlaceId(place.id)));
  const contagem = { matchedPlaceCount: 0, matchedVotes: 0, unmatchedPlaceCount: 0, unmatchedVotes: 0 };
  for (const [placeId, amount] of Object.entries(medicao.candidateByPlace)) {
    if (!Number.isFinite(amount)) continue;
    if (registryPlaceIds.has(placeId)) {
      contagem.matchedPlaceCount += 1;
      contagem.matchedVotes += amount;
    } else {
      contagem.unmatchedPlaceCount += 1;
      contagem.unmatchedVotes += amount;
    }
  }
  return contagem;
}

export function infoDaCandidata(
  medicao: Medicao,
  places: readonly PollingPlace[],
  nomesDosMunicipios: Map<string, string>,
): PollingCandidateInfo | null {
  const contest = medicao.candidateContest;
  if (!contest) return null;
  const scope = medicao.candidateScope;
  const casamento = casamentoComOCadastro(medicao, places);
  return {
    nomeUrna: contest.candidatura.nomeUrna,
    partido: contest.candidatura.partido,
    contestId: contest.id,
    contestLabel: getPollingCandidateContestLabel(contest),
    electionYear: contest.electionYear,
    officeCode: contest.officeCode,
    officeName: contest.officeName,
    round: contest.round,
    municipal: isMunicipalContest(contest),
    scopeIbgeCodes: scope ? [...scope] : null,
    scopeLabel: scope
      ? [...scope]
          .map((ibge) => contest.municipios[ibge]?.nome ?? nomesDosMunicipios.get(ibge) ?? ibge)
          .sort((a, b) => a.localeCompare(b, "pt-BR"))
          .join(", ")
      : STATE_LABEL,
    votesInContest: contest.votosNoEstado,
    placesInContest: Object.keys(medicao.candidateByPlace).length,
    matchedVotes: casamento.matchedVotes,
    matchedPlaceCount: casamento.matchedPlaceCount,
    unmatchedPlaceCount: casamento.unmatchedPlaceCount,
    unmatchedVotes: casamento.unmatchedVotes,
    votesWithoutPlace: contest.votosSemLocalDeVotacao,
  };
}
