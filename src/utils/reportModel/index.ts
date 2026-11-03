/**
 * Modelo dos relatórios exportados (PDF/XLSX): re-exporta tipos, células, nomes de
 * arquivo, documento e plano da pasta de trabalho.
 */
export { buildReportFilename, formatFileDate, formatGeneratedAt, resolveSheetNames, sanitizeSheetName, slugifyReport } from "./arquivos.ts";
export { REPORT_MISSING_TEXT, columnFormatFromMetric, columnHeaderWithUnit, formatReportCell, getColumnDecimals, getExcelNumberFormat, isNumericColumn } from "./celulas.ts";
export { createReportDocument, hasExportableContent, highlightValue } from "./documento.ts";
export { COVER_SHEET_NAME, buildCoverBlocks, buildWorkbookPlan, computeColumnWidths, type CoverBlock, type WorkbookPlan, type WorkbookSheetPlan } from "./planilha.ts";
export { type ReportAxisSpec, type ReportBarItem, type ReportBlock, type ReportBoxSeries, type ReportCell, type ReportChart, type ReportChartLegendItem, type ReportChartSpec, type ReportColumn, type ReportColumnFormat, type ReportDocument, type ReportField, type ReportHighlight, type ReportImage, type ReportOmission, type ReportPanel, type ReportPanelSpec, type ReportParetoMark, type ReportParetoPoint, type ReportPdfOptions, type ReportQuadrantCell, type ReportScatterPoint, type ReportSection, type ReportSource, type ReportTable, type ReportVariant } from "./tipos.ts";
