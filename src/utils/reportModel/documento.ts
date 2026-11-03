/**
 * Construção do documento de relatório: base, cartões e o teste de conteúdo exportável.
 * Valor de cartão ausente vira travessão, jamais "0". Documento sem nenhuma tabela não vira
 * arquivo: um .xlsx só com capa passaria a impressão de que "os dados estão aí".
 */
import { REPORT_MISSING_TEXT } from "./celulas.ts";
import type { ReportDocument } from "./tipos.ts";

export function createReportDocument(
  input: Omit<ReportDocument, "highlights" | "tables" | "omitted" | "images"> &
    Partial<Pick<ReportDocument, "highlights" | "tables" | "omitted" | "images">>,
): ReportDocument {
  return {
    highlights: [],
    tables: [],
    omitted: [],
    images: [],
    ...input,
  };
}

export function highlightValue(
  value: number | null,
  format: (value: number) => string,
) {
  return value === null || !Number.isFinite(value)
    ? REPORT_MISSING_TEXT
    : format(value);
}

export function hasExportableContent(doc: ReportDocument) {
  return doc.tables.some((table) => table.rows.length > 0);
}
