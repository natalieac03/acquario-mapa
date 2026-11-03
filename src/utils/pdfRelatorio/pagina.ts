/**
 * Geometria da página A4 retrato (mm) e contexto de desenho do relatório.
 *
 * PDF_MAX_ROWS é o teto de linhas por tabela: um recorte de locais de votação pode
 * ter milhares de unidades. O PDF é o documento de leitura, a planilha é a base
 * completa, e o corte é declarado na própria tabela, nunca silencioso. O contexto
 * guarda as páginas que levam marcador no topo ("Anexo municipal").
 */
import type { jsPDF } from "jspdf";
import type { PdfTheme } from "../pdfDraw/index.ts";

export const LARGURA = 210;
export const ALTURA = 297;
export const MARGEM = 16;
export const TOPO = 18;
export const RODAPE = 20;
export const UTIL = LARGURA - 2 * MARGEM;

export const PDF_MAX_ROWS = 250;

export type AutoTable = (doc: jsPDF, options: Record<string, unknown>) => void;

export type Contexto = {
  doc: jsPDF;
  tema: PdfTheme;
  autoTable: AutoTable;
  y: number;
  marcadores: Map<number, string>;
};

export function garantirEspaco(ctx: Contexto, necessario: number) {
  if (ctx.y + necessario <= ALTURA - RODAPE) return;
  novaPagina(ctx);
}

export function novaPagina(ctx: Contexto) {
  ctx.doc.addPage();
  ctx.y = TOPO;
}

export function noTopo(ctx: Contexto) {
  return ctx.y <= TOPO + 0.5;
}
