/**
 * Camada submunicipal: locais do TSE, votos por local e sigla, estado e modelo.
 * Unidade = local ou bairro agregado (NÃO polígono: soma dos locais no centroide
 * dos que têm coordenada); local sem coordenada não vira bolha, mas conta no
 * bairro e no índice. status "missing"/"pendente" = ETL não gerou, camada off.
 * - Três medidas: índice ideológico 0–10 (padrão, partyCode null), % de UMA sigla
 *   sobre os apurados (na troca de pleito cede à mais votada se a sigla não tem
 *   voto lá) e votos NOMINAIS da candidata (candidateContestId "ano-cargo-turno",
 *   de lista própria; candidateRate = por 1.000 eleitores).
 * - null = ausente, nunca 0 (candidateVotes null = ela não estava na urna ali).
 *   A tela diz por que a medida dela falta ("pendente"/"sem-recorte"). O TSE
 *   renumera seções: pleito antigo perde locais, contados em unmatched*, nunca
 *   descartados em silêncio. Faixas municipais por quantil só na medida dela;
 *   missingIndexCount (agente) é sobre o índice, missingValueCount (tela) não.
 */
import type { AnalysisBand, AnalysisSortDirection } from "./analysis";
import type { SpectrumBlock } from "./spectrum";

export type PollingPlace = {
  id: string;
  ibgeCode: string;
  municipalityName: string;
  zone: number;
  localCode: number;
  name: string;
  address: string;
  neighborhood: string;
  neighborhoodKey: string;
  cep: string;
  latitude: number | null;
  longitude: number | null;
  sectionCount: number;
  electorate: number;
};

export type PollingPlacesMetadata = {
  schemaVersion: number;
  status?: string;
  state?: string;
  placeCount: number;
  geocodedPlaceCount?: number;
  municipalityCount?: number;
  generatedAt?: string;
  source?: string;
  sourceUrl?: string;
  note?: string;
};

export type PollingPlacesDataset = {
  metadata: PollingPlacesMetadata;
  places: PollingPlace[];
};

export type PollingVotesDataset = {
  metadata: {
    schemaVersion?: number;
    contestId: string;
    electionYear?: number;
    round?: number;
    officeCode?: number;
    officeName?: string;
    placeCount?: number;
    generatedAt?: string;
    source?: string;
  };
  votes: Record<string, Record<string, number>>;
};

export type PollingViewMode = "places" | "neighborhoods";

export type PollingMetric = "indice" | "votoPartido" | "votosCandidata";

export type PollingPartyOption = {
  code: string;
  votes: number;
  sharePct: number;
};

export type PollingDataStatus =
  | "idle"
  | "loading"
  | "ready"
  | "missing"
  | "error";

export type PollingState = {
  contestId: string;
  viewMode: PollingViewMode;
  municipalityId: string | null;
  partyCode: string | null;
  candidateContestId: string | null;
  candidateRate: boolean;
  activeBands: AnalysisBand[];
  sortDirection: AnalysisSortDirection;
};

export type PollingUnit = {
  id: string;
  kind: "place" | "neighborhood";
  name: string;
  ibgeCode: string;
  municipalityName: string;
  neighborhood: string;
  neighborhoodKey: string;
  address: string;
  zone: number;
  latitude: number | null;
  longitude: number | null;
  electorate: number;
  sectionCount: number;
  placeCount: number;
  mappedPlaceCount: number;
  index: number | null;
  totalVotes: number;
  scoredVotes: number;
  unscoredVotes: number;
  coveragePct: number;
  blockVotes: Record<SpectrumBlock, number>;
  blockSharePct: Record<SpectrumBlock, number>;
  leadingPartyCode: string;
  leadingPartyVotes: number;
  partyVotes: number;
  partySharePct: number | null;
  candidateVotes: number | null;
  candidateVotesPerThousand: number | null;
  candidateInScope: boolean;
  value: number | null;
  band: AnalysisBand;
  rank: number;
};

export type PollingBubble = {
  id: string;
  kind: "place" | "neighborhood";
  name: string;
  ibgeCode: string;
  municipalityName: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  radius: number;
  color: string;
  value: number | null;
  electorate: number;
  coveragePct: number;
  placeCount: number;
  focused: boolean;
  candidateInScope: boolean;
};

export type PollingMunicipalityAggregate = {
  ibgeCode: string;
  name: string;
  placeCount: number;
  mappedPlaceCount: number;
  electorate: number;
  index: number | null;
  totalVotes: number;
  scoredVotes: number;
  coveragePct: number;
  partyVotes: number;
  partySharePct: number | null;
  candidateVotes: number | null;
  candidateVotesPerThousand: number | null;
  candidateInScope: boolean;
  value: number | null;
  band: AnalysisBand;
};

export type PollingSummary = {
  index: number | null;
  block: SpectrumBlock | null;
  electorate: number;
  totalVotes: number;
  scoredVotes: number;
  unscoredVotes: number;
  coveragePct: number;
  blockSharePct: Record<SpectrumBlock, number>;
  partyVotes: number;
  partySharePct: number | null;
  candidateVotes: number | null;
  candidateVotesPerThousand: number | null;
  candidateUnitsWithVotes: number;
  candidateUnitsOutOfScope: number;
  placeCount: number;
  mappedPlaceCount: number;
  neighborhoodCount: number;
  leadingPartyCode: string;
};

export type PollingCandidateAvailability =
  | "disponivel"
  | "pendente"
  | "sem-recorte";

export type PollingCandidateContestOption = {
  id: string;
  label: string;
  electionYear: number;
  officeCode: number;
  officeName: string;
  round: number;
  municipal: boolean;
  placeCount: number;
  votes: number;
};

export type PollingCandidateInfo = {
  nomeUrna: string;
  partido: string;
  contestId: string;
  contestLabel: string;
  electionYear: number;
  officeCode: number;
  officeName: string;
  round: number;
  municipal: boolean;
  scopeIbgeCodes: string[] | null;
  scopeLabel: string;
  votesInContest: number;
  placesInContest: number;
  matchedVotes: number;
  matchedPlaceCount: number;
  unmatchedPlaceCount: number;
  unmatchedVotes: number;
  votesWithoutPlace: number;
};

export type PollingModel = {
  contestId: string;
  contestLabel: string;
  waveYear: number;
  officeCode: number;
  officeName: string;
  metric: PollingMetric;
  partyCode: string;
  partyOptions: PollingPartyOption[];
  candidateRate: boolean;
  candidateAvailability: PollingCandidateAvailability;
  candidateOptions: PollingCandidateContestOption[];
  candidate: PollingCandidateInfo | null;
  viewMode: PollingViewMode;
  municipalityId: string | null;
  municipalityName: string | null;
  thresholds: number[];
  municipalityThresholds: number[];
  bandCounts: number[];
  units: PollingUnit[];
  filteredUnits: PollingUnit[];
  bubbles: PollingBubble[];
  hiddenBubbleCount: number;
  missingIndexCount: number;
  missingValueCount: number;
  placesWithoutCoordinateCount: number;
  electorateWithoutCoordinate: number;
  summary: PollingSummary;
  municipalityAggregates: PollingMunicipalityAggregate[];
  availableMunicipalities: Array<{
    ibgeCode: string;
    name: string;
    placeCount: number;
  }>;
};
