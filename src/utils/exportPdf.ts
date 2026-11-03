/**
 * Relatório em PDF: traduz o modelo num documento de leitura, montado em SEÇÕES
 * (`report.sections`) na ordem em que se lê; sem seções próprias recebe as padrão
 * (cartões, fontes, tabelas): o renderizador tem UM caminho só.
 * - jsPDF + jspdf-autotable, não pdfmake: cabeçalho repetido em toda página, quebra por
 *   linha e zebra; desenho em COORDENADAS para capa, cartões e gráficos em vetor
 *   (`pdfDraw.ts`); ~380 kB contra ~1,2 MB do pdfmake com fontes, por import dinâmico.
 * - ACENTUAÇÃO: as fontes padrão usam WinAnsi (cp1252), que cobre o português e sai
 *   extraível; símbolo fora dela (ex.: "→") passa por `toPdfText`, reexportado para os
 *   testes de texto. Embutir fonte UTF-8 custaria ~400 kB por arquivo.
 * - O anexo municipal é o ÚLTIMO conteúdo e só existe se for pedido.
 * - exportReportAsPdf resolve false sem nada para imprimir: relatório só com capa daria
 *   a impressão de que os dados estão ali.
 */
import { downloadBlobFile } from "./browser.ts";
import { criarTemaPdf } from "./pdfDraw/index.ts";
import { desenharCapa } from "./pdfRelatorio/capa.ts";
import { TOPO, type AutoTable, type Contexto } from "./pdfRelatorio/pagina.ts";
import { desenharRodapes } from "./pdfRelatorio/rodapes.ts";
import { desenharSecao, secaoAnexo, secoesPadrao } from "./pdfRelatorio/secoes.ts";
import {
  buildReportFilename,
  hasExportableContent,
  type ReportDocument,
  type ReportPdfOptions,
} from "./reportModel/index.ts";


const PDF_MIME = "application/pdf";

export { PDF_MAX_ROWS } from "./pdfRelatorio/pagina.ts";
export { getPdfColumns } from "./pdfRelatorio/tabela.ts";

export { toPdfText } from "./pdfDraw/index.ts";

async function carregarJsPdf() {
  const [jspdf, autotable] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = ((autotable as unknown as { default?: AutoTable })
    .default ?? (autotable as unknown as { autoTable: AutoTable }).autoTable) as AutoTable;
  return { jsPDF: jspdf.jsPDF, autoTable };
}

export async function renderReportPdf(
  report: ReportDocument,
  options: ReportPdfOptions = {},
) {
  const { jsPDF: JsPdf, autoTable } = await carregarJsPdf();
  const doc = new JsPdf({ unit: "mm", format: "a4", orientation: "portrait" });
  doc.setProperties({
    title: report.title,
    subject: `${report.subtitle} · ${report.scope}`,
    author: report.candidatura,
    keywords: [report.estado, report.scope, "TSE", "IBGE"].join(", "),
    creator: "Plataforma de inteligência eleitoral",
  });

  const ctx: Contexto = {
    doc,
    tema: criarTemaPdf(),
    autoTable,
    y: TOPO,
    marcadores: new Map<number, string>(),
  };

  desenharCapa(ctx, report);
  const secoes =
    report.sections && report.sections.length > 0
      ? [...report.sections]
      : secoesPadrao(report);
  if (options.incluirAnexoMunicipal && report.annexTable) {
    secoes.push(secaoAnexo(report.annexTable));
  }
  for (const section of secoes) desenharSecao(ctx, section);
  desenharRodapes(ctx, report);
  return doc;
}

export async function buildPdfBuffer(
  report: ReportDocument,
  options: ReportPdfOptions = {},
): Promise<ArrayBuffer> {
  const doc = await renderReportPdf(report, options);
  return doc.output("arraybuffer") as ArrayBuffer;
}

export async function exportReportAsPdf(
  report: ReportDocument,
  options: ReportPdfOptions = {},
): Promise<boolean> {
  const temNarrativa = (report.sections?.length ?? 0) > 0;
  if (!temNarrativa && !hasExportableContent(report)) return false;
  const doc = await renderReportPdf(report, options);
  downloadBlobFile(
    new Blob([doc.output("arraybuffer") as ArrayBuffer], { type: PDF_MIME }),
    buildReportFilename(report, "pdf"),
  );
  return true;
}
