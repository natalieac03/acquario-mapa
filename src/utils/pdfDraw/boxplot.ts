/**
 * Boxplot do PDF: hastes, caixa, mediana e extremos de cada série já resumida.
 * Hastes vão até o último ponto dentro de 1,5 amplitudes interquartis; a mediana é
 * traço branco DENTRO da caixa, que separa por vão, não por borda.
 */
import type { ReportAxisSpec, ReportBoxSeries } from "../reportModel/index.ts";
import { criarEscala, resumirCaixa, type Escala, type ResumoCaixa } from "./escala.ts";
import {
  type Caixa,
  FIO,
  type Pincel,
  T_LEGENDA,
  T_MARCA,
  desenharEixoDeValores,
  larguraDosRotulos,
} from "./layout.ts";
import { preencher, tracar } from "./primitivas.ts";
import { definirTexto, encurtar } from "./texto.ts";

type SpecDoBoxplot = { series: readonly ReportBoxSeries[]; axis: ReportAxisSpec };

function desenharCaixa(
  { doc, tema }: Pincel,
  { resumo, centro, altura }: { resumo: ResumoCaixa; centro: number; altura: number },
  { escala, step }: { escala: Escala; step: number },
) {
  tracar(doc, tema.tintaFraca, FIO);
  const xMin = escala.para(resumo.minimo);
  const xMax = escala.para(resumo.maximo);
  doc.line(xMin, centro, xMax, centro);
  doc.line(xMin, centro - altura / 3, xMin, centro + altura / 3);
  doc.line(xMax, centro - altura / 3, xMax, centro + altura / 3);
  const x1 = escala.para(resumo.q1);
  const x3 = escala.para(resumo.q3);
  preencher(doc, tema.rampa[step]);
  doc.rect(x1, centro - altura / 2, Math.max(0.6, x3 - x1), altura, "F");
  tracar(doc, tema.branco, 0.6);
  const xm = escala.para(resumo.mediana);
  doc.line(xm, centro - altura / 2, xm, centro + altura / 2);
  preencher(doc, tema.tintaFraca);
  for (const extremo of resumo.extremos) {
    doc.circle(escala.para(extremo), centro, 0.55, "F");
  }
}

function desenharSerie(
  pincel: Pincel,
  { serie, centro, x }: { serie: ReportBoxSeries; centro: number; x: number },
  geometria: { trilho: Caixa; escala: Escala; larguraRotulo: number; altura: number },
) {
  const { doc, tema } = pincel;
  definirTexto(doc, T_LEGENDA, tema.tinta);
  doc.text(encurtar(doc, serie.label, geometria.larguraRotulo - 2), x, centro - 0.4);
  if (serie.note) {
    definirTexto(doc, T_MARCA, tema.tintaFraca);
    doc.text(encurtar(doc, serie.note, geometria.larguraRotulo - 2), x, centro + 2.8);
  }
  const resumo = resumirCaixa(serie.values);
  if (!resumo) {
    definirTexto(doc, T_LEGENDA, tema.semDado);
    doc.text("sem dado", geometria.trilho.x + 1, centro + 0.8);
    return;
  }
  desenharCaixa(
    pincel,
    { resumo, centro, altura: geometria.altura },
    { escala: geometria.escala, step: serie.step ?? 0 },
  );
}

export function desenharBoxplot(pincel: Pincel, plot: Caixa, spec: SpecDoBoxplot) {
  const { doc, tema } = pincel;
  definirTexto(doc, T_LEGENDA, tema.tintaSuave);
  const larguraRotulo = larguraDosRotulos(doc, spec.series.map((serie) => serie.label), 0.4, plot.largura);
  const trilho: Caixa = {
    x: plot.x + larguraRotulo,
    y: plot.y,
    largura: Math.max(20, plot.largura - larguraRotulo - 3),
    altura: plot.altura,
  };
  const escala = criarEscala(
    spec.series.flatMap((serie) => serie.values),
    spec.axis,
    { inicio: trilho.x, fim: trilho.x + trilho.largura },
    4,
  );
  desenharEixoDeValores(pincel, plot, { trilho, escala, axis: spec.axis });

  const faixa = plot.altura / Math.max(1, spec.series.length);
  const geometria = { trilho, escala, larguraRotulo, altura: Math.min(7, faixa * 0.42) };
  spec.series.forEach((serie, indice) => {
    const centro = plot.y + faixa * indice + faixa / 2;
    desenharSerie(pincel, { serie, centro, x: plot.x }, geometria);
  });
}
