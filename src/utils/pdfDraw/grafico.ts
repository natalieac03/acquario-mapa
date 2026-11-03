/**
 * Bloco completo de um gráfico do PDF: título, subtítulo, legenda, desenho do tipo,
 * descrição, contagem de sem-dado e fonte. Cada tipo desenha em `plot` (área já
 * descontada dos eixos) ou em `bloco` (área inteira). A altura consumida é a mesma
 * que `medirGrafico` prometeu.
 */
import type { jsPDF } from "jspdf";
import type { ReportChart } from "../reportModel/index.ts";
import { desenharBarras } from "./barras.ts";
import { desenharBoxplot } from "./boxplot.ts";
import { desenharDispersao } from "./dispersao.ts";
import {
  type Caixa,
  EIXO_BASE,
  EIXO_DIREITA,
  EIXO_ESQUERDA,
  EIXO_TOPO,
  L_DESCRICAO,
  L_SUB,
  type Pincel,
  T_DESCRICAO,
  T_FONTE,
  T_SUB,
  T_TITULO,
  alturaDesenho,
  desenharLegenda,
  textoFonte,
  textoSemDado,
} from "./layout.ts";
import { desenharMultiplos } from "./multiplos.ts";
import { desenharPareto } from "./pareto.ts";
import { desenharQuadrantes } from "./quadrantes.ts";
import { type PdfTheme, TEMA_PADRAO } from "./tema.ts";
import { definirTexto, encurtar, paragrafo } from "./texto.ts";

type Spec = ReportChart["spec"];
type Area = { x: number; y: number; largura: number };
type Desenho = (pincel: Pincel, spec: Spec, areas: { plot: Caixa; bloco: Caixa }) => void;

const DESENHO_POR_TIPO: Record<Spec["kind"], Desenho> = {
  dispersao: (pincel, spec, { plot }) => desenharDispersao(pincel, plot, spec as Extract<Spec, { kind: "dispersao" }>),
  barras: (pincel, spec, { plot, bloco }) =>
    desenharBarras(pincel, { ...plot, x: bloco.x, largura: bloco.largura }, spec as Extract<Spec, { kind: "barras" }>),
  boxplot: (pincel, spec, { plot, bloco }) =>
    desenharBoxplot(pincel, { ...plot, x: bloco.x, largura: bloco.largura }, spec as Extract<Spec, { kind: "boxplot" }>),
  quadrantes: (pincel, spec, { plot, bloco }) =>
    desenharQuadrantes(
      pincel,
      { ...plot, x: bloco.x + 8, largura: bloco.largura - 8 },
      spec as Extract<Spec, { kind: "quadrantes" }>,
    ),
  pareto: (pincel, spec, { plot }) => desenharPareto(pincel, plot, spec as Extract<Spec, { kind: "pareto" }>),
  multiplos: (pincel, spec, { bloco }) => desenharMultiplos(pincel, bloco, spec as Extract<Spec, { kind: "multiplos" }>),
};

function desenharRodape({ doc, tema }: Pincel, chart: ReportChart, { x, y, largura }: Area) {
  let cursor = y;
  definirTexto(doc, T_DESCRICAO, tema.tintaSuave);
  cursor += paragrafo(doc, chart.description, { x, y: cursor + 2, largura, alturaLinha: L_DESCRICAO }) + 1.5;
  if (chart.semDado && chart.semDado.count > 0) {
    definirTexto(doc, T_FONTE, tema.tintaFraca);
    cursor += paragrafo(doc, textoSemDado(chart), { x, y: cursor, largura, alturaLinha: 3.2 });
  }
  if (chart.source) {
    definirTexto(doc, T_FONTE, tema.tintaFraca);
    cursor += paragrafo(doc, textoFonte(chart.source), { x, y: cursor, largura, alturaLinha: 3.2 });
  }
  return cursor - y;
}

export function desenharGrafico(
  doc: jsPDF,
  chart: ReportChart,
  { x, y, largura }: Area,
  tema: PdfTheme = TEMA_PADRAO,
): number {
  const pincel: Pincel = { doc, tema };
  let cursor = y;
  definirTexto(doc, T_TITULO, tema.tinta, "bold");
  doc.text(encurtar(doc, chart.title, largura), x, cursor + 3.6);
  cursor += 5.4;
  if (chart.subtitle) {
    definirTexto(doc, T_SUB, tema.tintaSuave);
    cursor += paragrafo(doc, chart.subtitle, { x, y: cursor + 1.4, largura, alturaLinha: L_SUB }) + 1;
  }
  cursor += desenharLegenda(pincel, chart.legend, { x, y: cursor, largura });

  const altura = alturaDesenho(chart);
  const plot: Caixa = {
    x: x + EIXO_ESQUERDA,
    y: cursor + EIXO_TOPO,
    largura: largura - EIXO_ESQUERDA - EIXO_DIREITA,
    altura: altura - EIXO_TOPO - EIXO_BASE,
  };
  DESENHO_POR_TIPO[chart.spec.kind](pincel, chart.spec, { plot, bloco: { x, y: cursor, largura, altura } });
  cursor += altura;
  cursor += desenharRodape(pincel, chart, { x, y: cursor, largura });
  return cursor - y + 4;
}
