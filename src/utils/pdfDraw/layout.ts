/**
 * Medidas, legenda e moldura comuns aos gráficos do PDF.
 *
 * - Corpos de texto em pontos, nada abaixo de 6,4 pt; margens em mm; traço "fio" de
 *   0,2 mm (o hairline de 1 px a 96 dpi ~ 0,26 mm). Cada tipo tem altura de desenho
 *   padrão quando não vem declarada.
 * - `medirGrafico` mede o bloco inteiro ANTES de desenhar, para o renderizador saber
 *   se a página aguenta: sem gráfico partido nem descrição órfã.
 * - Todo desenho recebe o `Pincel` (documento + tema). A marca da legenda repete a
 *   do gráfico (a caixa leva o traço claro da mediana dentro).
 * - Grade: fio sólido um passo acima da superfície, nunca tracejada (lê como
 *   "projeção") nem escura (competiria com o dado). Rótulo de escala que não cabe
 *   sem sobrepor some.
 */
import type { jsPDF } from "jspdf";
import type { ReportAxisSpec, ReportChart, ReportChartLegendItem } from "../reportModel/index.ts";
import type { Escala } from "./escala.ts";
import { preencher, tracar } from "./primitivas.ts";
import { type PdfTheme, TEMA_PADRAO } from "./tema.ts";
import { definirTexto, encurtar, escreverVertical, quebrar, toPdfText } from "./texto.ts";

export const T_TITULO = 9.5;

export const T_SUB = 7.4;

export const T_LEGENDA = 6.8;

export const T_DESCRICAO = 7.6;

export const T_FONTE = 6.8;

export const T_TICK = 6.4;

export const T_EIXO = 7;

export const T_MARCA = 6.6;

export const L_SUB = 3.4;

export const L_DESCRICAO = 3.6;

export const EIXO_ESQUERDA = 17;

export const EIXO_BASE = 11;

export const EIXO_TOPO = 4;

export const EIXO_DIREITA = 5;

export const FIO = 0.2;

export const TRACO_DADO = 0.5;

export function alturaDesenho(chart: ReportChart): number {
  if (chart.plotHeight) return chart.plotHeight;
  const spec = chart.spec;
  switch (spec.kind) {
    case "barras":
      return EIXO_BASE + EIXO_TOPO + Math.max(1, spec.items.length) * 10;
    case "boxplot":
      return EIXO_BASE + EIXO_TOPO + Math.max(1, spec.series.length) * 13;
    case "quadrantes":
      return 96;
    case "multiplos": {
      const linhas = Math.ceil(spec.panels.length / Math.max(1, spec.colunas));
      return linhas * 44 + 2;
    }
    default:
      return 62;
  }
}

function alturaLegenda(chart: ReportChart) {
  return chart.legend.length > 0 ? 4.6 : 0;
}

export function medirGrafico(
  doc: jsPDF,
  chart: ReportChart,
  largura: number,
): number {
  let altura = 5.4;
  if (chart.subtitle) {
    definirTexto(doc, T_SUB, TEMA_PADRAO.tintaSuave);
    altura += quebrar(doc, chart.subtitle, largura).length * L_SUB + 1;
  }
  altura += alturaLegenda(chart);
  altura += alturaDesenho(chart);
  definirTexto(doc, T_DESCRICAO, TEMA_PADRAO.tintaSuave);
  altura += quebrar(doc, chart.description, largura).length * L_DESCRICAO + 1.5;
  if (chart.semDado && chart.semDado.count > 0) {
    definirTexto(doc, T_FONTE, TEMA_PADRAO.tintaFraca);
    altura += quebrar(doc, textoSemDado(chart), largura).length * 3.2;
  }
  if (chart.source) {
    definirTexto(doc, T_FONTE, TEMA_PADRAO.tintaFraca);
    altura += quebrar(doc, textoFonte(chart.source), largura).length * 3.2;
  }
  return altura + 4;
}

export function textoSemDado(chart: ReportChart) {
  const semDado = chart.semDado;
  if (!semDado) return "";
  return `Sem dado (cinza): ${semDado.count} ${semDado.label}. Municípios sem valor não entram no gráfico e não valem zero.`;
}

export function textoFonte(source: { label: string; detail?: string; url?: string }) {
  return [source.label, source.detail, source.url].filter(Boolean).join(" · ");
}

export type Caixa = { x: number; y: number; largura: number; altura: number };

export type Pincel = { doc: jsPDF; tema: PdfTheme };

function marcaDaLegenda(pincel: Pincel, item: ReportChartLegendItem, x: number, linhaY: number) {
  const { doc, tema } = pincel;
  const cor = item.cinza ? tema.semDado : tema.rampa[item.step ?? 1];
  preencher(doc, cor);
  if (item.kind === "ponto") {
    doc.circle(x + 1.4, linhaY - 0.8, 1.2, "F");
  } else if (item.kind === "linha") {
    tracar(doc, cor, TRACO_DADO);
    doc.line(x, linhaY - 0.8, x + 4.4, linhaY - 0.8);
  } else if (item.kind === "caixaMediana") {
    doc.rect(x, linhaY - 2.2, 4.4, 2.6, "F");
    tracar(doc, tema.branco, 0.5);
    doc.line(x + 2.2, linhaY - 2.2, x + 2.2, linhaY + 0.4);
  } else {
    doc.rect(x, linhaY - 2.2, 4.4, 2.6, "F");
  }
}

export function desenharLegenda(
  pincel: Pincel,
  itens: readonly ReportChartLegendItem[],
  { x, y, largura }: { x: number; y: number; largura: number },
) {
  const { doc, tema } = pincel;
  if (itens.length === 0) return 0;
  definirTexto(doc, T_LEGENDA, tema.tintaSuave);
  let cursorX = x;
  const linhaY = y + 2;
  for (const item of itens) {
    const texto = toPdfText(item.label);
    const bloco = doc.getTextWidth(texto) + 8;
    if (cursorX + bloco > x + largura && cursorX > x) break;
    marcaDaLegenda(pincel, item, cursorX, linhaY);
    definirTexto(doc, T_LEGENDA, tema.tintaSuave);
    doc.text(texto, cursorX + 5.6, linhaY);
    cursorX += bloco;
  }
  return 4.6;
}

type EixoDaMoldura = { escala: Escala; axis: ReportAxisSpec };

function desenharGrade(
  { doc, tema }: Pincel,
  plot: Caixa,
  input: { x?: EixoDaMoldura; y?: EixoDaMoldura; grade?: "horizontal" | "vertical" | "nenhuma" },
) {
  const base = plot.y + plot.altura;
  const direita = plot.x + plot.largura;
  const grade = input.grade ?? "horizontal";
  if (input.y && grade === "horizontal") {
    tracar(doc, tema.linha, FIO);
    for (const tick of input.y.escala.ticks) {
      const y = input.y.escala.para(tick.valor);
      doc.line(plot.x, y, direita, y);
    }
  }
  if (input.x && grade === "vertical") {
    tracar(doc, tema.linha, FIO);
    for (const tick of input.x.escala.ticks) {
      const x = input.x.escala.para(tick.valor);
      doc.line(x, plot.y, x, base);
    }
  }
  tracar(doc, tema.linha, FIO);
  doc.line(plot.x, base, direita, base);
  doc.line(plot.x, plot.y, plot.x, base);
}

function desenharEixoY({ doc, tema }: Pincel, plot: Caixa, eixo: EixoDaMoldura) {
  definirTexto(doc, T_TICK, tema.tintaFraca);
  for (const tick of eixo.escala.ticks) {
    const y = eixo.escala.para(tick.valor);
    doc.text(tick.texto, plot.x - 1.6, y + 0.9, { align: "right" });
  }
  definirTexto(doc, T_EIXO, tema.tintaSuave);
  const titulo = encurtar(doc, `${eixo.axis.label} (${eixo.axis.unit})`, plot.altura);
  escreverVertical(doc, titulo, plot.x - 13.4, plot.y + plot.altura / 2);
}

function rotulosHorizontais(
  doc: jsPDF,
  escala: Escala,
  { baseTexto, direita }: { baseTexto: number; direita: number },
) {
  let ultimoFim = -Infinity;
  for (const tick of escala.ticks) {
    const x = escala.para(tick.valor);
    const meia = doc.getTextWidth(tick.texto) / 2;
    if (x - meia < ultimoFim + 1.2) continue;
    if (x + meia > direita) continue;
    doc.text(tick.texto, x, baseTexto, { align: "center" });
    ultimoFim = x + meia;
  }
}

function desenharEixoX({ doc, tema }: Pincel, plot: Caixa, eixo: EixoDaMoldura) {
  const base = plot.y + plot.altura;
  definirTexto(doc, T_TICK, tema.tintaFraca);
  rotulosHorizontais(doc, eixo.escala, { baseTexto: base + 3.4, direita: plot.x + plot.largura + 2 });
  definirTexto(doc, T_EIXO, tema.tintaSuave);
  const escalaTexto = eixo.axis.scale === "log10" ? " · escala logarítmica" : "";
  doc.text(
    encurtar(doc, `${eixo.axis.label} (${eixo.axis.unit})${escalaTexto}`, plot.largura),
    plot.x + plot.largura / 2,
    base + 7.6,
    { align: "center" },
  );
}

export function desenharMoldura(
  pincel: Pincel,
  plot: Caixa,
  input: {
    x?: EixoDaMoldura;
    y?: EixoDaMoldura;
    grade?: "horizontal" | "vertical" | "nenhuma";
  },
) {
  desenharGrade(pincel, plot, input);
  if (input.y) desenharEixoY(pincel, plot, input.y);
  if (input.x) desenharEixoX(pincel, plot, input.x);
}

export function larguraDosRotulos(doc: jsPDF, rotulos: readonly string[], fracaoMaxima: number, larguraTotal: number) {
  return Math.min(
    larguraTotal * fracaoMaxima,
    Math.max(...rotulos.map((rotulo) => doc.getTextWidth(toPdfText(rotulo))), 20) + 2,
  );
}

export function desenharEixoDeValores(
  { doc, tema }: Pincel,
  plot: Caixa,
  { trilho, escala, axis }: { trilho: Caixa; escala: Escala; axis: ReportAxisSpec },
) {
  tracar(doc, tema.linha, FIO);
  for (const tick of escala.ticks) {
    const x = escala.para(tick.valor);
    doc.line(x, plot.y, x, plot.y + plot.altura - 2);
  }
  definirTexto(doc, T_TICK, tema.tintaFraca);
  rotulosHorizontais(doc, escala, { baseTexto: plot.y + plot.altura + 2.6, direita: Infinity });
  definirTexto(doc, T_EIXO, tema.tintaSuave);
  doc.text(
    encurtar(doc, `${axis.label} (${axis.unit})`, trilho.largura),
    trilho.x + trilho.largura / 2,
    plot.y + plot.altura + 6.4,
    { align: "center" },
  );
}
