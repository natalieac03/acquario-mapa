/** Fachada do histórico eleitoral no mapa; as faixas reaproveitam o toggle da análise. */
export { changeElectionCandidate, changeElectionComparisonContest, changeElectionContest, getDefaultElectionState, sanitizeElectionState } from "./estado.ts";
export { createElectionCsv, formatElectionMetricValue, getElectionCsvFilename, getElectionRangeLabel } from "./exportacao.ts";
export { buildElectionModel } from "./modelo.ts";
export { ELECTION_METRICS, findComparableCandidate, getComparableContests, isElectionDatasetPendente } from "./pleitos.ts";
export { toggleAnalysisBand as toggleElectionBand } from "../analysis/index.ts";
