/** Fachada do espectro político; as faixas reaproveitam o toggle da análise. */
export { SPECTRUM_BLOCKS, SPECTRUM_BLOCK_LABELS, SPECTRUM_COLORS, SPECTRUM_METRICS, SPECTRUM_SHIFT_COLORS, SPECTRUM_SHIFT_THRESHOLDS, getSpectrumMetricColors } from "./constantes.ts";
export { getDefaultSpectrumState, sanitizeSpectrumState } from "./estado.ts";
export { createSpectrumCsv, getSpectrumCsvFilename } from "./exportacao.ts";
export { buildPartySpectrumIndex, classifySpectrumBlock, normalizePartyCode, resolvePartyScore, resolveWaveYear, type PartySpectrumIndex } from "./indice.ts";
export { buildSpectrumModel, computeContestIndices, getAbsoluteThresholds } from "./modelo.ts";
export { buildContestsFromElections, buildContestsFromPartyVotes, buildSpectrumContests, getSpectrumContestLabel, type PartyVotesDataset } from "./pleitos.ts";
export { describeSpectrumIndex, describeSpectrumShift, formatSpectrumValue, getSpectrumBandLabel, getSpectrumRangeLabel, getSpectrumShiftBandLabel } from "./rotulos.ts";
export { toggleAnalysisBand as toggleSpectrumBand } from "../analysis/index.ts";
