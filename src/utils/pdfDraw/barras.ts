/**
 * Gráfico de barras horizontais do PDF.
 *
 * - Espessura máxima de barra: 6,4 mm (24 px a 96 dpi).
 * - A etiqueta do valor tem faixa própria à direita: a barra nunca cresce por cima
 *   dela, então nenhum número é escrito dentro da barra nem cortado.
 * - Sem dado: nenhuma barra, só o texto de sem-dado; escrever zero seria inventar
 *   apuração.
 */
import { decimalFixo } from "../format.ts";
import type { ReportAxisSpec, ReportBarItem } from "../reportModel/index.ts";
import { criarEscala, type Escala } from "./escala.ts";
import {
  type Caixa,
  type Pincel,
  T_LEGENDA,
  T_MARCA,
  desenharEixoDeValores,
  larguraDosRotulos,
} from "./layout.ts";
import { preencher } from "./primitivas.ts";
import { definirTexto, encurtar } from "./texto.ts";

const BARRA_MAXIMA = 6.4;

type SpecDasBarras = { items: readonly ReportBarItem[]; axis: ReportAxisSpec };

type Geometria = {
  trilho: Caixa;
  escala: Escala;
  larguraRotulo: number;
  faixa: number;
  espessura: number;
};

function geometriaDasBarras({ doc, tema }: Pincel, plot: Caixa, spec: SpecDasBarras): Geometria {
  definirTexto(doc, T_LEGENDA, tema.tintaSuave);
  const larguraRotulo = larguraDosRotulos(doc, spec.items.map((item) => item.label), 0.42, plot.largura);
  const larguraValor = 20;
  const trilho: Caixa = {
    x: plot.x + larguraRotulo,
    y: plot.y,
    largura: Math.max(20, plot.largura - larguraRotulo - larguraValor),
    altura: plot.altura,
  };
  const valores = spec.items.map((item) => item.value).filter((valor): valor is number => valor !== null);
  const escala = criarEscala(
    [0, ...valores],
    { ...spec.axis, min: spec.axis.min ?? 0 },
    { inicio: trilho.x, fim: trilho.x + trilho.largura },
    3,
  );
  const faixa = plot.altura / Math.max(1, spec.items.length);
  return { trilho, escala, larguraRotulo, faixa, espessura: Math.min(BARRA_MAXIMA, faixa * 0.5) };
}

function desenharBarra(
  { doc, tema }: Pincel,
  { item, centro, x }: { item: ReportBarItem; centro: number; x: number },
  { geometria, spec }: { geometria: Geometria; spec: SpecDasBarras },
) {
  const { trilho, escala, larguraRotulo, espessura } = geometria;
  definirTexto(doc, T_LEGENDA, tema.tinta);
  doc.text(encurtar(doc, item.label, larguraRotulo - 2), x, centro + 0.6);
  if (item.note) {
    definirTexto(doc, T_MARCA, tema.tintaFraca);
    doc.text(encurtar(doc, item.note, larguraRotulo - 2), x, centro + 3.6);
  }
  if (item.value === null) {
    definirTexto(doc, T_LEGENDA, tema.semDado);
    doc.text("sem dado", trilho.x + 1, centro + 0.8);
    return;
  }
  const fim = escala.para(item.value);
  preencher(doc, tema.rampa[item.step ?? 1]);
  doc.rect(trilho.x, centro - espessura / 2, Math.max(0.4, fim - trilho.x), espessura, "F");
  definirTexto(doc, T_LEGENDA, tema.tinta);
  doc.text(
    `${decimalFixo(item.value, spec.axis.decimals ?? 1)}${spec.axis.unit.startsWith("%") ? "%" : ""}`,
    fim + 1.6,
    centro + 0.8,
  );
}

export function desenharBarras(pincel: Pincel, plot: Caixa, spec: SpecDasBarras) {
  const geometria = geometriaDasBarras(pincel, plot, spec);
  desenharEixoDeValores(pincel, plot, { trilho: geometria.trilho, escala: geometria.escala, axis: spec.axis });
  spec.items.forEach((item, indice) => {
    const centro = plot.y + geometria.faixa * indice + geometria.faixa / 2;
    desenharBarra(pincel, { item, centro, x: plot.x }, { geometria, spec });
  });
}
