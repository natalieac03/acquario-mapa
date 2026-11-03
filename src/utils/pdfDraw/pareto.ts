/**
 * Curva de Pareto (concentração do voto) do PDF.
 *
 * - Barras e linha do acumulado dividem O MESMO eixo: as duas são percentagem do
 *   mesmo total de votos, e dois eixos y inventariam uma relação.
 * - As etiquetas dos marcos NÃO ficam ao lado do ponto (os cortes de 5, 10 e 20
 *   municípios cairiam quase no mesmo lugar): empilham no canto inferior direito,
 *   a única região sistematicamente vazia de uma curva acumulada, ligadas ao ponto
 *   por linha de chamada, desenhada só quando há distância suficiente.
 */
import type { ReportAxisSpec, ReportParetoPoint } from "../reportModel/index.ts";
import { criarEscala, type Escala } from "./escala.ts";
import { type Caixa, FIO, type Pincel, TRACO_DADO, T_MARCA, desenharMoldura } from "./layout.ts";
import { preencher, tracar } from "./primitivas.ts";
import { definirTexto, toPdfText } from "./texto.ts";

type Marco = { posicao: number; acumuladoPct: number; label: string };
type SpecDoPareto = {
  points: readonly ReportParetoPoint[];
  marcos: readonly Marco[];
  axis: ReportAxisSpec;
};
type Escalas = { x: Escala; y: Escala };

function desenharSeries({ doc, tema }: Pincel, plot: Caixa, { spec, escalas }: { spec: SpecDoPareto; escalas: Escalas }) {
  const total = spec.points.length;
  const largura = Math.max(0.35, plot.largura / Math.max(1, total) - 0.15);
  preencher(doc, tema.rampa[0]);
  for (const ponto of spec.points) {
    const x = escalas.x.para(ponto.posicao);
    const y = escalas.y.para(ponto.participacaoPct);
    const base = escalas.y.para(0);
    doc.rect(x - largura / 2, y, largura, Math.max(0.3, base - y), "F");
  }
  tracar(doc, tema.rampa[1], TRACO_DADO);
  let anterior: { x: number; y: number } | null = null;
  for (const ponto of spec.points) {
    const atual = { x: escalas.x.para(ponto.posicao), y: escalas.y.para(ponto.acumuladoPct) };
    if (anterior) doc.line(anterior.x, anterior.y, atual.x, atual.y);
    anterior = atual;
  }
}

function desenharMarco(
  { doc, tema }: Pincel,
  plot: Caixa,
  { marco, indice, escalas }: { marco: Marco; indice: number; escalas: Escalas },
) {
  const x = escalas.x.para(marco.posicao);
  const y = escalas.y.para(marco.acumuladoPct);
  tracar(doc, tema.linha, FIO);
  doc.line(x, plot.y + plot.altura, x, y);
  definirTexto(doc, T_MARCA, tema.tinta);
  const texto = toPdfText(marco.label);
  const larguraTexto = doc.getTextWidth(texto);
  const alvoY = plot.y + plot.altura - 3.4 - indice * 4.2;
  const cabeDireita = x + 2.6 + larguraTexto <= plot.x + plot.largura;
  const alvoX = cabeDireita ? x + 2.6 : x - 2.6 - larguraTexto;
  if (alvoY - y > 3) {
    tracar(doc, tema.linha, FIO);
    doc.line(cabeDireita ? x + 1.2 : x - 1.2, alvoY - 1, x, y + 1.6);
  }
  doc.text(texto, alvoX, alvoY);
  preencher(doc, tema.rampa[2]);
  tracar(doc, tema.branco, 0.3);
  doc.circle(x, y, 1.1, "FD");
}

export function desenharPareto(pincel: Pincel, plot: Caixa, spec: SpecDoPareto) {
  const total = spec.points.length;
  const escalas: Escalas = {
    x: criarEscala(
      [1, Math.max(1, total)],
      { label: "Municípios", unit: "posição no ranking", min: 0, max: Math.max(1, total), decimals: 0 },
      { inicio: plot.x, fim: plot.x + plot.largura },
      4,
    ),
    y: criarEscala(
      [0, 100],
      { ...spec.axis, min: 0, max: 100, decimals: 0 },
      { inicio: plot.y + plot.altura, fim: plot.y },
      4,
    ),
  };
  desenharMoldura(pincel, plot, {
    x: {
      escala: escalas.x,
      axis: { label: "Municípios ordenados do mais votado ao menos votado", unit: "posição" },
    },
    y: { escala: escalas.y, axis: spec.axis },
  });
  desenharSeries(pincel, plot, { spec, escalas });
  spec.marcos.forEach((marco, indice) => {
    if (marco.posicao > total) return;
    desenharMarco(pincel, plot, { marco, indice, escalas });
  });
}
