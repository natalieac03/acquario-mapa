/**
 * Formatação pt-BR das células do relatório, para o PDF e para o Excel.
 * - Ausência vira travessão no PDF (e no cálculo de largura): nunca "0", nunca vazio.
 * - Formato numérico do Excel gravado no dialeto canônico (vírgula de milhar, ponto
 *   decimal) com a marcação pt-BR `[$-416]` (LCID 0x416): cada aplicativo o renderiza no
 *   idioma do usuário; sem ela um Excel em inglês exibiria "41,250 votos" por 41.250.
 *   Ano e código não levam separador nem marcação: "2024" é igual em qualquer Excel.
 * - Percentuais são guardados já em pontos (25,4 = 25,4%): o "%" entra como literal, não
 *   como o operador `%` do Excel, que dividiria o valor por 100.
 * - O cabeçalho leva a unidade sem repeti-la quando o rótulo já a carrega. O formato vem do
 *   indicador da aba Análise (a mesma definição na tela e na planilha); moeda vira decimal
 *   de 2 casas, com a unidade no cabeçalho.
 */
import type { AnalysisMetricDefinition } from "../../types/analysis";
import { decimalFixo, inteiro } from "../format.ts";
import type { ReportCell, ReportColumn } from "./tipos.ts";

export const REPORT_MISSING_TEXT = "—";

export function getColumnDecimals(column: ReportColumn) {
  if (column.format === "decimal" || column.format === "percentual") {
    return column.decimals ?? 1;
  }
  return 0;
}

export function formatReportCell(value: ReportCell, column: ReportColumn) {
  if (value === null || value === undefined) return REPORT_MISSING_TEXT;
  if (typeof value === "string") {
    return value.trim() === "" ? REPORT_MISSING_TEXT : value;
  }
  if (!Number.isFinite(value)) return REPORT_MISSING_TEXT;
  const decimals = getColumnDecimals(column);
  if (column.format === "numero") return String(value);
  if (column.format === "inteiro") return inteiro(value);
  if (column.format === "percentual") {
    return `${decimalFixo(value, decimals)}%`;
  }
  if (column.format === "decimal") return decimalFixo(value, decimals);
  return inteiro(value);
}

const IDIOMA_PT_BR = "[$-416]";

export function getExcelNumberFormat(column: ReportColumn): string | null {
  const decimals = getColumnDecimals(column);
  const casas = decimals > 0 ? `.${"0".repeat(decimals)}` : "";
  if (column.format === "numero") return "0";
  if (column.format === "inteiro") return `${IDIOMA_PT_BR}#,##0`;
  if (column.format === "decimal") return `${IDIOMA_PT_BR}#,##0${casas}`;
  if (column.format === "percentual") {
    return `${IDIOMA_PT_BR}#,##0${casas}"%"`;
  }
  return null;
}

export function isNumericColumn(column: ReportColumn) {
  return column.format !== "texto";
}

export function columnHeaderWithUnit(label: string, unit: string) {
  if (!unit.trim()) return label;
  if (label.includes("(")) return label;
  return `${label} (${unit})`;
}

export function columnFormatFromMetric(
  valueFormat: AnalysisMetricDefinition["valueFormat"],
): Pick<ReportColumn, "format" | "decimals"> {
  if (valueFormat === "integer") return { format: "inteiro" };
  if (valueFormat === "percent") return { format: "percentual", decimals: 1 };
  if (valueFormat === "currency") return { format: "decimal", decimals: 2 };
  return { format: "decimal", decimals: 1 };
}
