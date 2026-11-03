/** Fachada da análise territorial por faixas (estado, métricas, faixas, modelo e CSV). */
export { ALL_ANALYSIS_BANDS, getDefaultAnalysisState, sanitizeAnalysisState, toggleAnalysisBand } from "./estado.ts";
export { createAnalysisCsv, getAnalysisCsvFilename } from "./exportacao.ts";
export { calculateQuantileThresholds, getAnalysisBand, getAnalysisRangeLabel } from "./faixas.ts";
export { ANALYSIS_METRICS, ELECTORAL_ANALYSIS_METRICS, SOCIOECONOMIC_ANALYSIS_METRICS, getAnalysisMetric } from "./metricas.ts";
export { buildAnalysisModel } from "./modelo.ts";
export { formatAnalysisMetricValue, getAnalysisMetricValue } from "./valores.ts";
