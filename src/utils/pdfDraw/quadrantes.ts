/**
 * Matriz de quadrantes do PDF. Todas as células têm a MESMA superfície: o dado é a
 * contagem, e pintar cada quadrante de uma cor inventaria uma escala que não
 * existe. A contagem é medida na mesma fonte em que é escrita.
 */
import { inteiro } from "../format.ts";
import type { ReportAxisSpec, ReportQuadrantCell } from "../reportModel/index.ts";
import { type Caixa, type Pincel, T_EIXO, T_LEGENDA, T_MARCA } from "./layout.ts";
import { preencher } from "./primitivas.ts";
import { definirTexto, encurtar, escreverVertical, quebrar } from "./texto.ts";

type SpecDosQuadrantes = {
  cells: readonly ReportQuadrantCell[];
  x: ReportAxisSpec;
  y: ReportAxisSpec;
  medianaX: number;
  medianaY: number;
};

const VAO = 2;

function desenharCelula({ doc, tema }: Pincel, celula: ReportQuadrantCell, area: Caixa) {
  const { x, y, largura, altura } = area;
  preencher(doc, tema.superficie);
  doc.rect(x, y, largura, altura, "F");

  const contagem = inteiro(celula.count);
  definirTexto(doc, 15, tema.tinta, "bold");
  doc.text(contagem, x + 3.4, y + 8.6);
  const larguraContagem = doc.getTextWidth(contagem);
  definirTexto(doc, T_MARCA, tema.tintaFraca);
  doc.text(celula.count === 1 ? "município" : "municípios", x + 3.4 + larguraContagem + 1.6, y + 8.6);

  definirTexto(doc, T_LEGENDA, tema.tintaSuave);
  const rotulo = quebrar(doc, celula.label, largura - 6.8).slice(0, 3);
  rotulo.forEach((linha, indice) => {
    doc.text(linha, x + 3.4, y + 13 + indice * 3.1);
  });

  let cursor = y + 13 + rotulo.length * 3.1 + 2.4;
  definirTexto(doc, T_MARCA, tema.tinta);
  for (const nome of celula.items.slice(0, celula.limite)) {
    if (cursor > y + altura - 2.4) break;
    doc.text(encurtar(doc, `· ${nome}`, largura - 6.8), x + 3.4, cursor);
    cursor += 3.1;
  }
  if (celula.count > celula.items.length && cursor <= y + altura - 2.4) {
    definirTexto(doc, T_MARCA, tema.tintaFraca);
    doc.text(`+ ${inteiro(celula.count - celula.items.length)} no grupo`, x + 3.4, cursor);
  }
}

function desenharEixos({ doc, tema }: Pincel, plot: Caixa, spec: SpecDosQuadrantes, larguraCelula: number) {
  definirTexto(doc, T_EIXO, tema.tintaSuave);
  escreverVertical(
    doc,
    encurtar(doc, `${spec.y.label} (${spec.y.unit})`, plot.altura),
    plot.x - 4.6,
    plot.y + plot.altura / 2,
  );
  definirTexto(doc, T_EIXO, tema.tintaSuave);
  doc.text(
    encurtar(doc, `${spec.x.label} (${spec.x.unit})`, plot.largura),
    plot.x + plot.largura / 2,
    plot.y + plot.altura + 6.6,
    { align: "center" },
  );
  definirTexto(doc, T_MARCA, tema.tintaFraca);
  doc.text("abaixo da mediana", plot.x + larguraCelula / 2, plot.y + plot.altura + 3, {
    align: "center",
  });
  doc.text(
    "igual ou acima da mediana",
    plot.x + larguraCelula + VAO + larguraCelula / 2,
    plot.y + plot.altura + 3,
    { align: "center" },
  );
}

export function desenharQuadrantes(pincel: Pincel, plot: Caixa, spec: SpecDosQuadrantes) {
  const largura = (plot.largura - VAO) / 2;
  const altura = (plot.altura - VAO) / 2;
  for (const celula of spec.cells) {
    desenharCelula(pincel, celula, {
      x: plot.x + (celula.xAcima ? largura + VAO : 0),
      y: plot.y + (celula.yAcima ? 0 : altura + VAO),
      largura,
      altura,
    });
  }
  desenharEixos(pincel, plot, spec, largura);
}
