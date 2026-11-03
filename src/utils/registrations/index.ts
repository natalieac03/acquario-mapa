/** Fachada dos cadastros de campanha no mapa (estado, importação, modelo, resumo e CSV). */
export { getDefaultRegistrationState, sanitizeRegistrationState, toggleRegistrationBand } from "./estado.ts";
export { createRegistrationAggregateCsv, createRegistrationImportTemplateCsv, formatRegistrationMetricValue, getRegistrationRangeLabel } from "./exportacao.ts";
export { parseRegistrationImportCsv, toLocalRegistration } from "./importacao.ts";
export { buildRegistrationModel } from "./modelo.ts";
export { normalizeNeighborhoodKey } from "./registros.ts";
export { buildRegistrationModelFromSummary, registrationSummaryQuery } from "./resumo.ts";
export { REGISTRATION_METRICS, REGISTRATION_SOURCES, REGISTRATION_SOURCE_LABELS, REGISTRATION_STATUSES, REGISTRATION_STATUS_LABELS, REGISTRATION_WINDOW_LABELS } from "./rotulos.ts";
