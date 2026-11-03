/** Fachada da exportação do mapa em PNG (geometria, estilo, desenho e um montador por camada). */
export { buildAnalysisMapExport } from "./analise.ts";
export { exportMapAsPng, renderMapExportCanvas } from "./desenho.ts";
export { buildSpectrumMapExport } from "./espectro.ts";
export { buildBandStyleMap } from "./estilo.ts";
export { MAP_EXPORT_ATTRIBUTION, MAP_EXPORT_BACKGROUND, MAP_EXPORT_WIDTH, computeExportLayout, computeShapeBounds, createEquirectangularProjection, type MapExportBounds, type MapExportData, type MapExportFeatureStyle, type MapExportLayout, type MapExportLegendEntry, type MapExportPoint, type MapExportShape } from "./geometria.ts";
export { buildElectionMapExport } from "./historico.ts";
export { buildPollingMapExport } from "./locais.ts";
