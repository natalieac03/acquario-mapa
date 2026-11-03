/**
 * `buildPollingModel`: o modelo da camada de locais a partir de locais, votos do
 * pleito do espectro e trajetória da candidata.
 *
 * - Votos null = arquivo do pleito ainda não existe; contest null = sem pleitos.
 *   Trajetória null ou pendente = a medida de votos da candidata não é oferecida.
 * - O teto de bolhas tira o excedente do mapa, nunca do índice.
 * - O leque de siglas sai do pleito INTEIRO, não do recorte (filtrar município não
 *   faz a sigla escolhida sumir do seletor), e só com sigla de voto apurado. Sigla
 *   pedida sem voto apurado cede lugar à mais votada, para o mapa não ficar vazio.
 * - Na medida da candidata a identificação do pleito é a DELA (nomeia CSV, PNG e
 *   relatório). A onda do survey segue a MESMA regra do espectro municipal.
 */
import type { CandidateContest, CandidateDataset } from "../../types/candidate/index.ts";
import type { PollingModel, PollingPartyOption, PollingPlace, PollingState } from "../../types/pollingPlaces";
import type { PartySpectrumRegistry, SpectrumSourceContest } from "../../types/spectrum";
import { ALL_ANALYSIS_BANDS } from "../analysis/index.ts";
import { getSpectrumContestLabel, resolveWaveYear, type PartySpectrumIndex } from "../spectrum/index.ts";
import {
  getPollingCandidateAvailability,
  getPollingCandidateContestLabel,
  listPollingCandidateContests,
} from "./candidata.ts";
import { POLLING_MAX_BUBBLES, getPollingContestId } from "./configuracao.ts";
import {
  classificarMunicipios,
  classificarUnidades,
  cortesDasFaixas,
  filtrarUnidades,
  montarBolhas,
} from "./faixas.ts";
import {
  prepararMedicao,
  resolverPleitoDaCandidata,
  votosDoPleitoPorSigla,
  type Medicao,
} from "./medicao.ts";
import { infoDaCandidata, locaisSemCoordenada, resumoDoRecorte } from "./resumo.ts";
import { agregadosMunicipais, unidadesDeBairro, unidadesDeLocal } from "./unidades.ts";

export type PollingModelInput = {
  places: PollingPlace[];
  votes: Record<string, Record<string, number>> | null;
  index: PartySpectrumIndex;
  registry: PartySpectrumRegistry;
  contest: SpectrumSourceContest | null;
  candidate?: CandidateDataset | null;
  state: PollingState;
  maxBubbles?: number;
};

function opcoesDeSigla(places: readonly PollingPlace[], votesByPlace: Medicao["votesByPlace"]): PollingPartyOption[] {
  const { porSigla, total } = votosDoPleitoPorSigla(places, votesByPlace);
  return Object.entries(porSigla)
    .map(([code, partyVotes]) => ({
      code,
      votes: partyVotes,
      sharePct: total > 0 ? (partyVotes / total) * 100 : 0,
    }))
    .sort((a, b) => b.votes - a.votes || a.code.localeCompare(b.code, "pt-BR"));
}

function siglaEmFoco(metric: Medicao["metric"], opcoes: PollingPartyOption[], pedida: string | null) {
  if (metric !== "votoPartido") return "";
  return opcoes.find((option) => option.code === pedida)?.code ?? opcoes[0]?.code ?? "";
}

function noRecorte<T extends { ibgeCode: string }>(itens: readonly T[], municipalityId: string | null) {
  return municipalityId ? itens.filter((item) => item.ibgeCode === municipalityId) : [...itens];
}

function identificacaoDoPleito(candidateContest: CandidateContest | null, contest: SpectrumSourceContest | null) {
  return {
    contestId: candidateContest ? candidateContest.id : contest ? getPollingContestId(contest) : "",
    contestLabel: candidateContest
      ? getPollingCandidateContestLabel(candidateContest)
      : contest
        ? getSpectrumContestLabel(contest)
        : "",
  };
}

export function buildPollingModel(input: PollingModelInput): PollingModel {
  const { places, registry, contest, candidate = null, state, maxBubbles = POLLING_MAX_BUBBLES } = input;
  const waveYear = contest ? resolveWaveYear(registry, contest.electionYear) : registry.metadata.waves[0].year;
  const candidateContest = resolverPleitoDaCandidata(candidate, state);
  const base = prepararMedicao({ index: input.index, waveYear, state, candidateContest, votes: input.votes });
  const partyOptions = opcoesDeSigla(places, base.votesByPlace);
  const medicao: Medicao = { ...base, partyCode: siglaEmFoco(base.metric, partyOptions, state.partyCode) };

  const neighborhoodUnits = unidadesDeBairro(medicao, places);
  const municipais = agregadosMunicipais(medicao, places);
  const municipalityId = state.municipalityId;
  const scopedUnits = noRecorte(
    state.viewMode === "neighborhoods" ? neighborhoodUnits : unidadesDeLocal(medicao, places),
    municipalityId,
  );
  const cortes = cortesDasFaixas(medicao.metric, registry, scopedUnits, municipais.valores);
  const units = classificarUnidades(scopedUnits, cortes.thresholds);
  const filteredUnits = filtrarUnidades(units, state);
  const municipalityAggregates = classificarMunicipios(municipais.valores, cortes.municipalityThresholds);
  const scopedPlaces = noRecorte(places, municipalityId);

  return {
    ...identificacaoDoPleito(candidateContest, contest),
    waveYear,
    officeCode: candidateContest?.officeCode ?? contest?.officeCode ?? 0,
    officeName: candidateContest?.officeName ?? contest?.officeName ?? "",
    metric: medicao.metric,
    partyCode: medicao.partyCode,
    partyOptions,
    candidateRate: medicao.candidateRate,
    candidateAvailability: getPollingCandidateAvailability(candidate),
    candidateOptions: listPollingCandidateContests(candidate),
    candidate: infoDaCandidata(medicao, places, municipais.nomes),
    viewMode: state.viewMode,
    municipalityId,
    municipalityName: municipalityId ? municipais.nomes.get(municipalityId) ?? null : null,
    ...cortes,
    bandCounts: ALL_ANALYSIS_BANDS.map(
      (band) => units.filter((unit) => unit.value !== null && unit.band === band).length,
    ),
    units,
    filteredUnits,
    ...montarBolhas(units, { metric: medicao.metric, focadas: filteredUnits, maxBubbles }),
    missingIndexCount: units.filter((unit) => unit.index === null).length,
    missingValueCount: units.filter((unit) => unit.value === null).length,
    ...locaisSemCoordenada(scopedPlaces),
    summary: resumoDoRecorte(medicao, {
      places: scopedPlaces,
      registry,
      units,
      neighborhoodCount: noRecorte(neighborhoodUnits, municipalityId).length,
    }),
    municipalityAggregates,
    availableMunicipalities: municipalityAggregates.map((item) => ({
      ibgeCode: item.ibgeCode,
      name: item.name,
      placeCount: item.placeCount,
    })),
  };
}
