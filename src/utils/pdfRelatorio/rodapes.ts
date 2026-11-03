/**
 * Rodapés do relatório, desenhados no fim, com o total de páginas já conhecido:
 * "página X de Y" sai com o número real, sem placeholder trocado depois, e o
 * marcador de anexo entra no mesmo passo. A capa também leva rodapé: capa sem
 * paginação parece página perdida.
 */
import { definirTexto, toPdfText } from "../pdfDraw/index.ts";
import type { ReportDocument } from "../reportModel/index.ts";
import { ALTURA, MARGEM, TOPO, UTIL, type Contexto } from "./pagina.ts";

export function desenharRodapes(ctx: Contexto, report: ReportDocument) {
  const { doc, tema } = ctx;
  const total = doc.getNumberOfPages();
  const data = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(report.generatedAt);
  for (let pagina = 1; pagina <= total; pagina += 1) {
    doc.setPage(pagina);
    const marcador = ctx.marcadores.get(pagina);
    if (marcador && pagina > 1) {
      definirTexto(doc, 7, tema.tintaFraca);
      doc.text(toPdfText(marcador), MARGEM + UTIL, TOPO - 8, { align: "right" });
      doc.setDrawColor(tema.linha[0], tema.linha[1], tema.linha[2]);
      doc.setLineWidth(0.2);
      doc.line(MARGEM, TOPO - 6, MARGEM + UTIL, TOPO - 6);
    }
    if (pagina === 1) continue;
    doc.setDrawColor(tema.linha[0], tema.linha[1], tema.linha[2]);
    doc.setLineWidth(0.2);
    doc.line(MARGEM, ALTURA - 14, MARGEM + UTIL, ALTURA - 14);
    definirTexto(doc, 7, tema.tintaFraca);
    doc.text(toPdfText(report.attribution), MARGEM, ALTURA - 10);
    doc.text(
      toPdfText(`Página ${pagina} de ${total} · ${data}`),
      MARGEM + UTIL,
      ALTURA - 10,
      { align: "right" },
    );
  }
  doc.setPage(1);
  definirTexto(doc, 7, tema.tintaFraca);
  doc.text(toPdfText(report.attribution), MARGEM, ALTURA - 10);
  doc.text(
    toPdfText(`Página 1 de ${total} · ${data}`),
    MARGEM + UTIL,
    ALTURA - 10,
    { align: "right" },
  );
  doc.setDrawColor(tema.linha[0], tema.linha[1], tema.linha[2]);
  doc.setLineWidth(0.2);
  doc.line(MARGEM, ALTURA - 14, MARGEM + UTIL, ALTURA - 14);
}
