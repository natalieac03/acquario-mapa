/**
 * Espectro ideológico: registro de notas dos partidos (survey ABCP, por onda),
 * pleito normalizado e estado e modelo da camada.
 * - SpectrumSourceContest é o pleito que o índice lê, venha do snapshot de
 *   candidaturas (2018/2022) ou do de votos por partido (2020/2024), com votos
 *   por município já agregados por sigla.
 * - comparisonContestId é a base do deslocamento, nunca o próprio pleito; null
 *   desliga a comparação (e zera comparação e deslocamento no modelo).
 * - Índice na escala 0–10; null quando nenhum voto caiu em partido com nota.
 *   shift = índice atual − comparado, positivo = moveu para a direita, null
 *   (nunca zero) quando falta índice em um dos dois pleitos.
 */
import type { AnalysisBand, AnalysisSortDirection } from "./analysis";
import type { MunicipalityProfile } from "./electorate";

export type SpectrumBlock = "left" | "center" | "right";

export type SpectrumWaveYear = number;

export type PartySpectrumWave = {
  year: SpectrumWaveYear;
  respondents: number;
  institution: string;
  citation: string;
  doi: string;
  url: string;
};

export type PartySpectrumEntry = {
  code: string;
  name: string;
  tseNumbers: number[];
  aliases: string[];
  scores: Record<string, number | null>;
  derivedFrom?: Record<string, string[]>;
  absorbed?: string[];
  mergedInto?: string;
  mergedYear?: number;
  note?: string;
};

export type PartySpectrumRegistry = {
  metadata: {
    schemaVersion: number;
    title: string;
    description: string;
    scale: {
      minimum: number;
      maximum: number;
      minimumLabel: string;
      maximumLabel: string;
    };
    blockThresholds: {
      leftMaximum: number;
      rightMinimum: number;
      rationale: string;
    };
    waveByElectionYear: Record<string, number>;
    waves: PartySpectrumWave[];
    limitations: string[];
  };
  parties: PartySpectrumEntry[];
};

export type ResolvedPartyScore = {
  code: string;
  name: string;
  score: number;
  block: SpectrumBlock;
  derived: boolean;
};

export type SpectrumSourceContest = {
  id: string;
  electionYear: number;
  round: number;
  officeCode: number;
  officeName: string;
  origin: "candidates" | "parties";
  waveYear: SpectrumWaveYear;
  stateTotalVotes: number;
  municipalities: Record<string, Record<string, number>>;
};

export type SpectrumMetricId =
  | "index"
  | "shift"
  | "left"
  | "center"
  | "right"
  | "coverage";

export type SpectrumBandMode = "absolute" | "quantile";

export type SpectrumState = {
  contestId: string;
  metricId: SpectrumMetricId;
  comparisonContestId: string | null;
  bandMode: SpectrumBandMode;
  activeBands: AnalysisBand[];
  sortDirection: AnalysisSortDirection;
};

export type SpectrumMunicipalityItem = {
  municipality: MunicipalityProfile;
  index: number | null;
  totalVotes: number;
  scoredVotes: number;
  unscoredVotes: number;
  coveragePct: number;
  blockVotes: Record<SpectrumBlock, number>;
  blockSharePct: Record<SpectrumBlock, number>;
  leadingPartyCode: string;
  leadingPartyVotes: number;
  comparisonIndex: number | null;
  shift: number | null;
  value: number | null;
  band: AnalysisBand;
  rank: number;
};

export type SpectrumUnscoredParty = {
  code: string;
  votes: number;
  stateSharePct: number;
};

export type SpectrumModel = {
  contest: SpectrumSourceContest;
  wave: PartySpectrumWave;
  comparisonContest: SpectrumSourceContest | null;
  comparisonWave: PartySpectrumWave | null;
  metricId: SpectrumMetricId;
  metricLabel: string;
  metricShortLabel: string;
  bandMode: SpectrumBandMode;
  thresholds: number[];
  bandCounts: number[];
  allItems: SpectrumMunicipalityItem[];
  filteredItems: SpectrumMunicipalityItem[];
  missingMunicipalityCount: number;
  focusedMinimum: number;
  focusedMaximum: number;
  stateIndex: number | null;
  stateComparisonIndex: number | null;
  stateShift: number | null;
  stateBlockSharePct: Record<SpectrumBlock, number>;
  stateCoveragePct: number;
  stateTotalVotes: number;
  stateScoredVotes: number;
  unscoredParties: SpectrumUnscoredParty[];
  weightedByElectorate: boolean;
};
