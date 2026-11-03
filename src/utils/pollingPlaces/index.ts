/**
 * Camada SUBMUNICIPAL: votação por local de votação.
 *
 * Reusa as primitivas de `spectrum.ts` (`resolvePartyScore`, `classifySpectrumBlock`,
 * `resolveWaveYear`, `getAbsoluteThresholds`) e a disciplina de nulos do projeto:
 * unidade sem voto com nota fica com índice `null`, fora do ranking e das faixas.
 * O que vira cor, faixa, ranking e CSV é `unit.value`, o valor da métrica ativa (ver
 * `getPollingMetric`); o índice segue calculado sempre, porque o agregado municipal
 * depende dele.
 *
 * Gancho de malha de bairros: não há polígono de bairro no projeto. Se existir
 * `src/data/neighborhoods-{ibge}.geojson`, a camada deve pintar o polígono em vez
 * da bolha agregada; até lá o modo "Bairros" desenha uma bolha por bairro no
 * centroide dos locais. Teste do gancho: `hasNeighborhoodMesh` em `pollingData.ts`.
 */
export { canonicalPlaceId, getPollingCandidateAvailability, getPollingCandidateContestLabel, getPollingCandidateScope, listPollingCandidateContests } from "./candidata.ts";
export { POLLING_BUBBLE_MAX_RADIUS, POLLING_BUBBLE_MIN_RADIUS, POLLING_CANDIDATE_COLORS, POLLING_MAX_BUBBLES, POLLING_METRICS, POLLING_SHARE_COLORS, POLLING_SHARE_THRESHOLDS, POLLING_VIEW_MODES, getPollingBubbleRadius, getPollingContestId, getPollingMetric, getPollingMetricColors, getPollingNeighborhoodKey, getPollingThresholds } from "./configuracao.ts";
export { createPollingCsv, getPollingCsvFilename } from "./csv.ts";
export { getDefaultPollingState, sanitizePollingState, togglePollingBand } from "./estado.ts";
export { buildPollingModel, type PollingModelInput } from "./modelo.ts";
export { isPollingPlacesDatasetPending, parsePollingPlacesDataset, parsePollingVotesDataset } from "./parsers.ts";
export { describePollingLayer, describePollingScope, formatPollingValue, getPollingBandLabel, getPollingMaximumValue, getPollingMetricLabel, getPollingMetricShortLabel, getPollingRangeLabel, getPollingUnitLabel, getPollingValueRatio, type PollingLabelOptions } from "./rotulos.ts";
