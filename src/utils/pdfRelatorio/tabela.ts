/**
 * Tabelas do relatório em PDF (jspdf-autotable). Colunas técnicas ficam só na
 * planilha; as notas de rodapé saem na ordem em que são lidas.
 * - Largura de coluna MEDIDA com a fonte da tabela, nunca estimada por contagem de
 *   caracteres: mínimo (maior PALAVRA do cabeçalho e, em coluna numérica, o número
 *   inteiro) e desejado (cabeçalho e maior célula em uma linha). Sobra espaço:
 *   cresce todo mundo na proporção do desejado; nem os mínimos cabem: encolhe
 *   proporcionalmente e o cabeçalho quebra. Padding de 4,4 mm por célula.
 * - A altura estimada conta a célula que QUEBRA em duas linhas; as notas, medidas
 *   antes e indivisíveis, entram na margem inferior do autotable (+9 = 5 mm de
 *   respiro, 2 mm do garantirEspaco, 2 de sobra), a mesma da reserva estimada.
 * - "striped" é o único tema com zebra; cores da paleta da campanha, zebra discreta
 *   na superfície secundária. Tabela CURTA não se parte (a página vira antes); longa
 *   pagina com cabeçalho repetido; cabeçalho + três linhas é o mínimo na página.
 */
import type { jsPDF } from "jspdf";
import { definirTexto, encurtar, paragrafo, quebrar, toPdfText, type PdfTheme } from "../pdfDraw/index.ts";
import { formatReportCell, isNumericColumn, type ReportColumn, type ReportTable } from "../reportModel/index.ts";
import { ALTURA, MARGEM, RODAPE, TOPO, UTIL, garantirEspaco, novaPagina, type Contexto } from "./pagina.ts";

const PADDING = 4.4;

export function getPdfColumns(table: ReportTable): ReportColumn[] {
  const visiveis = table.columns.filter((column) => !column.pdfHidden);
  return visiveis.length > 0 ? visiveis : table.columns;
}

function linhasVisiveis(table: ReportTable, maxRows: number) {
  const indices = table.columns
    .map((column, indice) => ({ column, indice }))
    .filter(({ column }) => !column.pdfHidden)
    .map(({ indice }) => indice);
  const usados = indices.length > 0 ? indices : table.columns.map((_, i) => i);
  return table.rows
    .slice(0, maxRows)
    .map((row) =>
      usados.map((indice) =>
        formatReportCell(row[indice] ?? null, table.columns[indice]),
      ),
    );
}

function montarNotas(table: ReportTable, maxRows: number): string[] {
  const notas = [...(table.notes ?? [])];
  if (table.rows.length > maxRows) {
    notas.unshift(
      `Mostrando as ${maxRows} primeiras de ${table.rows.length} linhas. A pasta de trabalho em Excel traz todas.`,
    );
  }
  if (table.columns.some((column) => column.pdfHidden)) {
    notas.push(
      "Colunas técnicas (códigos e denominadores) ficaram fora deste documento e estão na planilha em Excel.",
    );
  }
  notas.push(
    "Travessão (—) significa dado não apurado. Zero significa zero apurado.",
  );
  return notas;
}

type MedidasDasColunas = { cabecalhoCheio: number[]; minimos: number[]; desejados: number[] };

function maiorPalavra(doc: jsPDF, texto: string) {
  return Math.max(
    ...toPdfText(texto)
      .split(/[\s·]+/)
      .map((palavra) => doc.getTextWidth(palavra)),
    0,
  );
}

function maiorCelula(linhas: string[][], indice: number, medir: (texto: string) => number) {
  return linhas.reduce((maior, linha) => Math.max(maior, medir(linha[indice] ?? "")), 0);
}

function medirColunas(doc: jsPDF, tema: PdfTheme, columns: ReportColumn[], linhas: string[][]): MedidasDasColunas {
  definirTexto(doc, 8, tema.tinta, "bold");
  const cabecalhoCheio = columns.map((column) => doc.getTextWidth(toPdfText(column.header)));
  const cabecalhoPalavra = columns.map((column) => maiorPalavra(doc, column.header));
  definirTexto(doc, 8, tema.tinta);
  const celulaCheia = columns.map((_, indice) => maiorCelula(linhas, indice, (texto) => doc.getTextWidth(texto)));
  const celulaPalavra = columns.map((_, indice) => maiorCelula(linhas, indice, (texto) => maiorPalavra(doc, texto)));
  const minimos = columns.map((column, indice) =>
    Math.max(
      cabecalhoPalavra[indice],
      isNumericColumn(column) ? celulaCheia[indice] : celulaPalavra[indice],
    ) + PADDING,
  );
  const desejados = columns.map((_, indice) =>
    Math.max(cabecalhoCheio[indice], celulaCheia[indice], minimos[indice] - PADDING) +
    PADDING,
  );
  return { cabecalhoCheio, minimos, desejados };
}

function distribuirLarguras({ minimos, desejados }: MedidasDasColunas): number[] {
  const somaMinimos = minimos.reduce((soma, valor) => soma + valor, 0);
  const somaDesejados = desejados.reduce((soma, valor) => soma + valor, 0);
  if (somaDesejados <= UTIL) {
    return desejados.map((valor) => (valor * UTIL) / somaDesejados);
  }
  if (somaMinimos <= UTIL) {
    const folga = UTIL - somaMinimos;
    const excedentes = desejados.map(
      (valor, indice) => valor - minimos[indice],
    );
    const somaExcedentes = excedentes.reduce((soma, valor) => soma + valor, 0) || 1;
    return minimos.map(
      (valor, indice) => valor + (folga * excedentes[indice]) / somaExcedentes,
    );
  }
  return minimos.map((valor) => (valor * UTIL) / somaMinimos);
}

function estiloDasColunas(columns: ReportColumn[], larguras: number[]) {
  const columnStyles: Record<number, { halign: "right" | "left"; cellWidth: number }> = {};
  columns.forEach((column, indice) => {
    columnStyles[indice] = {
      halign: isNumericColumn(column) ? "right" : "left",
      cellWidth: larguras[indice],
    };
  });
  return columnStyles;
}

function medirNotas(doc: jsPDF, tema: PdfTheme, notas: string[]) {
  definirTexto(doc, 7.5, tema.tintaFraca);
  const blocos = notas.map((nota) => ({
    linhas: quebrar(doc, `• ${nota}`, UTIL),
  }));
  const altura = blocos.reduce(
    (soma, bloco) => soma + bloco.linhas.length * 3.4 + 1,
    0,
  );
  return { blocos, altura };
}

function alturasDaTabela(
  doc: jsPDF,
  tema: PdfTheme,
  { linhas, larguras, cabecalhoCheio }: { linhas: string[][]; larguras: number[]; cabecalhoCheio: number[] },
) {
  definirTexto(doc, 8, tema.tinta);
  const linhasDaLinha = (linha: string[]) =>
    Math.max(
      1,
      ...linha.map((celula, indice) =>
        Math.ceil(
          doc.getTextWidth(celula ?? "") / Math.max(2, larguras[indice] - PADDING),
        ),
      ),
    );
  const corpo = linhas.reduce(
    (soma, linha) => soma + 3.6 + linhasDaLinha(linha) * 3.2,
    0,
  );
  const cabecalho =
    3.6 +
    Math.max(
      ...cabecalhoCheio.map((largura, indice) =>
        Math.ceil(largura / Math.max(2, larguras[indice] - PADDING)),
      ),
      1,
    ) * 3.2;
  return { cabecalho, corpo };
}

function tituloDaTabela(ctx: Contexto, table: ReportTable) {
  const { doc, tema } = ctx;
  definirTexto(doc, 9.5, tema.tinta, "bold");
  doc.text(encurtar(doc, table.title, UTIL), MARGEM, ctx.y + 3.4);
  ctx.y += 5;
  if (table.subtitle) {
    definirTexto(doc, 7.4, tema.tintaSuave);
    ctx.y += paragrafo(doc, table.subtitle, { x: MARGEM, y: ctx.y + 1, largura: UTIL, alturaLinha: 3.4 }) + 1;
  }
  doc.setDrawColor(tema.linha[0], tema.linha[1], tema.linha[2]);
  doc.setLineWidth(0.2);
  doc.line(MARGEM, ctx.y, MARGEM + UTIL, ctx.y);
  ctx.y += 2.6;
}

function opcoesDoAutoTable(
  ctx: Contexto,
  dados: { columns: ReportColumn[]; linhas: string[][]; larguras: number[] },
  alturaNotas: number,
) {
  const { tema } = ctx;
  return {
    head: [dados.columns.map((column) => toPdfText(column.header))],
    body: dados.linhas,
    startY: ctx.y,
    margin: {
      left: MARGEM,
      right: MARGEM,
      top: TOPO,
      bottom: RODAPE + alturaNotas + 9,
    },
    theme: "striped",
    showHead: "everyPage",
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 2 },
      textColor: tema.tinta,
      lineColor: tema.linha,
      lineWidth: 0,
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: tema.marca,
      textColor: tema.branco,
      fontStyle: "bold",
      fontSize: 8,
    },
    alternateRowStyles: { fillColor: tema.superficie },
    columnStyles: estiloDasColunas(dados.columns, dados.larguras),
  };
}

function escreverNotas(ctx: Contexto, notas: ReturnType<typeof medirNotas>) {
  const { doc, tema } = ctx;
  garantirEspaco(ctx, notas.altura + 2);
  definirTexto(doc, 7.5, tema.tintaFraca);
  for (const bloco of notas.blocos) {
    bloco.linhas.forEach((linha, indice) => {
      doc.text(linha, MARGEM, ctx.y + indice * 3.4);
    });
    ctx.y += bloco.linhas.length * 3.4 + 1;
  }
  ctx.y += 6;
}

export function desenharTabela(ctx: Contexto, table: ReportTable, maxRows: number) {
  const { doc, tema } = ctx;
  const columns = getPdfColumns(table);
  const linhas = linhasVisiveis(table, maxRows);

  definirTexto(doc, 7.4, tema.tintaSuave);
  const alturaSub = table.subtitle
    ? quebrar(doc, table.subtitle, UTIL).length * 3.4
    : 0;
  garantirEspaco(ctx, 22 + alturaSub);

  const medidas = medirColunas(doc, tema, columns, linhas);
  const larguras = distribuirLarguras(medidas);
  const notas = medirNotas(doc, tema, montarNotas(table, maxRows));
  const alturas = alturasDaTabela(doc, tema, { linhas, larguras, cabecalhoCheio: medidas.cabecalhoCheio });
  const alturaEstimada = 12 + alturaSub + alturas.cabecalho + alturas.corpo + notas.altura + 9;
  const alturaUtil = ALTURA - TOPO - RODAPE;
  if (
    linhas.length <= 25 &&
    ctx.y + alturaEstimada > ALTURA - RODAPE &&
    alturaEstimada <= alturaUtil
  ) {
    novaPagina(ctx);
  }
  tituloDaTabela(ctx, table);
  ctx.autoTable(doc, opcoesDoAutoTable(ctx, { columns, linhas, larguras }, notas.altura));

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? ctx.y;
  ctx.y = finalY + 5;
  escreverNotas(ctx, notas);
}
