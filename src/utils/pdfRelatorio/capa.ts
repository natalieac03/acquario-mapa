/**
 * Capa do relatório em PDF.
 *
 * - A faixa tem altura VARIÁVEL (mínimo 72 mm): cada linha é escrita a partir do
 *   fim da anterior e a faixa fecha onde o texto terminou.
 * - O estado só entra no escopo quando o recorte ainda não o nomeia, para a capa
 *   não sair com "Goiás · Goiás".
 * - Topo dividido: candidatura à esquerda, marca da versão à direita, para o badge
 *   não cair por cima do nome.
 */
import { definirTexto, encurtar, quebrar } from "../pdfDraw/index.ts";
import { formatGeneratedAt, type ReportDocument } from "../reportModel/index.ts";
import { LARGURA, MARGEM, UTIL, type Contexto } from "./pagina.ts";

const FAIXA_MINIMA = 72;

export function desenharCapa(ctx: Contexto, report: ReportDocument) {
  const { doc, tema } = ctx;
  definirTexto(doc, 23, tema.branco, "bold");
  const titulo = quebrar(doc, report.title, UTIL).slice(0, 3);
  let base = 34 + titulo.length * 10;
  const linhas: Array<{ texto: string; size: number; y: number }> = [];
  linhas.push({ texto: report.subtitle, size: 12, y: base });
  base += 7;
  const escopo = report.scope.includes(report.estado)
    ? report.scope
    : `${report.scope} · ${report.estado}`;
  linhas.push({ texto: escopo, size: 9.5, y: base });
  base += 6.4;
  linhas.push({
    texto: `Gerado em ${formatGeneratedAt(report.generatedAt)}`,
    size: 8,
    y: base,
  });
  const altura = Math.max(FAIXA_MINIMA, base + 9);

  doc.setFillColor(tema.marca[0], tema.marca[1], tema.marca[2]);
  doc.rect(0, 0, LARGURA, altura, "F");
  definirTexto(doc, 9, tema.branco, "bold");
  const badge = report.versionBadge ?? "";
  const larguraNome = badge === "" ? UTIL : UTIL * 0.52;
  doc.text(encurtar(doc, report.candidatura, larguraNome), MARGEM, 20);
  if (badge !== "") {
    definirTexto(doc, 8, tema.branco, "bold");
    doc.text(encurtar(doc, badge, UTIL * 0.46), MARGEM + UTIL, 20, {
      align: "right",
    });
  }
  definirTexto(doc, 23, tema.branco, "bold");
  titulo.forEach((linha, indice) => doc.text(linha, MARGEM, 34 + indice * 10));
  for (const linha of linhas) {
    definirTexto(doc, linha.size, tema.branco);
    doc.text(encurtar(doc, linha.texto, UTIL), MARGEM, linha.y);
  }
  ctx.y = altura + 10;
}
