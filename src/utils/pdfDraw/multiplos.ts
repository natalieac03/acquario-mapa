/**
 * Pequenos múltiplos do PDF: uma grade de painéis, cada um com título, subtítulo,
 * corpo e rodapé (contagem de sem-dado e nota curta de até duas linhas). Cada
 * painel reserva 3 mm de respiro no pé, para a contagem de "sem dado" do último
 * não encostar na descrição textual do gráfico.
 */
import { inteiro } from "../format.ts";
import type { ReportPanel } from "../reportModel/index.ts";
import { desenharDispersao } from "./dispersao.ts";
import { type Caixa, type Pincel, T_MARCA, T_SUB } from "./layout.ts";
import { preencher } from "./primitivas.ts";
import { definirTexto, encurtar, quebrar } from "./texto.ts";
import { desenharTira } from "./tira.ts";

function desenharCabecalho({ doc, tema }: Pincel, painel: ReportPanel, { x, y, largura }: Omit<Caixa, "altura">) {
  definirTexto(doc, T_SUB, tema.tinta, "bold");
  doc.text(encurtar(doc, painel.title, largura), x, y + 3.2);
  if (!painel.subtitle) return y + 6.4;
  definirTexto(doc, T_MARCA, tema.tintaFraca);
  doc.text(encurtar(doc, painel.subtitle, largura), x, y + 6.4);
  return y + 9;
}

function desenharRodape({ doc, tema }: Pincel, painel: ReportPanel, corpo: Caixa) {
  let rodape = corpo.y + corpo.altura + 2.6;
  if (painel.semDado && painel.semDado > 0) {
    preencher(doc, tema.semDado);
    doc.rect(corpo.x, rodape - 1.8, 2.2, 2.2, "F");
    definirTexto(doc, T_MARCA, tema.tintaFraca);
    doc.text(`${inteiro(painel.semDado)} sem dado`, corpo.x + 3.2, rodape);
    rodape += 3.2;
  }
  if (painel.note) {
    definirTexto(doc, T_MARCA, tema.tintaSuave);
    quebrar(doc, painel.note, corpo.largura)
      .slice(0, 2)
      .forEach((texto, posicao) => doc.text(texto, corpo.x, rodape + posicao * 2.9));
  }
}

function desenharPainel(pincel: Pincel, painel: ReportPanel, area: Caixa) {
  const { x, y, largura, altura } = area;
  const topo = desenharCabecalho(pincel, painel, area);
  const notaAltura = painel.note ? 6 : 0;
  const semDadoAltura = painel.semDado && painel.semDado > 0 ? 3.4 : 0;
  const corpo: Caixa = {
    x,
    y: topo,
    largura,
    altura: Math.max(12, y + altura - topo - notaAltura - semDadoAltura),
  };
  if (painel.spec.kind === "tira") {
    desenharTira(pincel, corpo, painel.spec);
  } else {
    desenharDispersao(pincel, corpo, painel.spec, true);
  }
  desenharRodape(pincel, painel, corpo);
}

export function desenharMultiplos(
  pincel: Pincel,
  plot: Caixa,
  spec: { panels: readonly ReportPanel[]; colunas: number },
) {
  const colunas = Math.max(1, spec.colunas);
  const linhas = Math.ceil(spec.panels.length / colunas);
  const vao = 4;
  const largura = (plot.largura - vao * (colunas - 1)) / colunas;
  const altura = (plot.altura - vao * (linhas - 1)) / linhas - 3;
  spec.panels.forEach((painel, indice) => {
    const coluna = indice % colunas;
    const linha = Math.floor(indice / colunas);
    desenharPainel(pincel, painel, {
      x: plot.x + coluna * (largura + vao),
      y: plot.y + linha * (altura + vao),
      largura,
      altura,
    });
  });
}
