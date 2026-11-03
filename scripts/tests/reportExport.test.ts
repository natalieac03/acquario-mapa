/**
 * Protege a ida e volta dos relatórios em arquivo (.xlsx e PDF) com payload sintético inline.
 * reportModel.test.ts prova que o modelo está certo; este prova que ele chegou intacto ao
 * arquivo. exceljs e jsPDF rodam no node:test sem adaptação, então nada aqui é pulado.
 * - Ausente é célula vazia, zero é zero (a linha sem denominador apurado é a que importa); a
 *   ausência também é declarada na capa, nunca preenchida.
 * - Capa com título, candidatura, fonte e data/hora; cabeçalho em negrito no vermelho da
 *   campanha, painel congelado na primeira linha, autofiltro (lido de volta em notação A1),
 *   larguras pelo conteúdo, zebra nas linhas pares e numFmt no dialeto canônico do OOXML.
 * - Código IBGE segue texto, para não virar número e perder zero à esquerda.
 * - PDF: as fontes padrão gravam cp1252, então a leitura latin1 acha os acentos e o travessão
 *   do dado ausente vira U+0097 (o que o pdftotext reconverte para "—"); rodapé "Página X de Y".
 */
import assert from "node:assert/strict";
import test from "node:test";
import type { ReportDocument } from "../../src/utils/reportModel/index.ts";
import { buildReportFilename } from "../../src/utils/reportModel/index.ts";
import { buildWorkbookBuffer } from "../../src/utils/exportExcel.ts";
import { buildPdfBuffer, renderReportPdf } from "../../src/utils/exportPdf.ts";

const AGORA = new Date("2026-08-17T17:32:00Z");

function documento(): ReportDocument {
  return {
    filenameBase: "relatorio-teste",
    title: "Trajetória eleitoral",
    subtitle: "Visão geral da carreira",
    scope: "Deputada Federal 2022 · 1º turno",
    candidatura: "Dra. Adriana Accorsi · PT",
    estado: "Goiás",
    generatedAt: AGORA,
    highlights: [
      {
        label: "Melhor votação",
        value: "96.000",
        note: "2022 · Deputada Federal",
      },
      { label: "Crescimento municipal", value: "—", note: "sem par comparável" },
    ],
    tables: [
      {
        id: "municipios",
        title: "Municípios 2022",
        subtitle: "Ordenado por votos absolutos",
        columns: [
          { header: "Posição", format: "numero" },
          { header: "Município", format: "texto" },
          { header: "Código IBGE", format: "texto", pdfHidden: true },
          { header: "Votos", format: "inteiro" },
          { header: "% dos válidos", format: "percentual", decimals: 2 },
          { header: "Índice", format: "decimal", decimals: 1 },
        ],
        rows: [
          [1, "Goiânia", "5208707", 40000, 12.35, 4.2],
          [2, "Anápolis", "5201405", 12000, 8.4, 5],
          [3, "Luziânia", "5212501", 0, null, null],
        ],
        notes: ["Percentual sobre os válidos apurados no município."],
        source: {
          label: "TSE · Resultados por município",
          detail: "Eleições 2022 · Deputada Federal · 1º turno",
          url: "https://dadosabertos.tse.jus.br/",
        },
      },
    ],
    omitted: [
      {
        title: "Cruzamento com indicadores",
        reason: "Nenhum município tem % dos válidos e o indicador ao mesmo tempo.",
      },
    ],
    images: [],
    attribution: "Elaborado com dados públicos TSE/IBGE",
  };
}

test("a pasta de trabalho abre e preserva ausência, formato e congelamento", async () => {
  const buffer = await buildWorkbookBuffer(documento());
  const mod = (await import("exceljs")) as unknown as {
    default?: { Workbook: new () => import("exceljs").Workbook };
    Workbook: new () => import("exceljs").Workbook;
  };
  const Excel = mod.default ?? mod;
  const lida = new Excel.Workbook();
  await lida.xlsx.load(buffer);

  assert.deepEqual(
    lida.worksheets.map((sheet) => sheet.name),
    ["Capa e fontes", "Municípios 2022"],
  );

  const capa = lida.getWorksheet("Capa e fontes");
  assert.ok(capa);
  if (!capa) return;
  const textoDaCapa: string[] = [];
  capa.eachRow((row) => {
    row.eachCell((cell) => {
      if (typeof cell.value === "string") textoDaCapa.push(cell.value);
    });
  });
  assert.ok(textoDaCapa.includes("Trajetória eleitoral"));
  assert.ok(textoDaCapa.includes("Dra. Adriana Accorsi · PT"));
  assert.ok(textoDaCapa.includes("TSE · Resultados por município"));
  assert.ok(
    textoDaCapa.some((texto) => texto.includes("17/08/2026 às 14:32")),
    "a capa declara data e hora de geração",
  );
  assert.ok(textoDaCapa.includes("Cruzamento com indicadores"));

  const dados = lida.getWorksheet("Municípios 2022");
  assert.ok(dados);
  if (!dados) return;

  const cabecalho = dados.getRow(1);
  assert.equal(cabecalho.getCell(2).value, "Município");
  assert.equal(cabecalho.getCell(2).font?.bold, true);
  assert.deepEqual(cabecalho.getCell(2).fill, {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFC1121F" },
  });

  assert.equal(dados.views.length, 1);
  assert.equal(dados.views[0].state, "frozen");
  assert.equal(
    (dados.views[0] as { ySplit?: number }).ySplit,
    1,
    "o cabeçalho continua visível ao rolar 246 municípios",
  );
  assert.equal(dados.autoFilter, "A1:F1");

  assert.ok((dados.getColumn(2).width ?? 0) >= 11);

  const luziania = dados.getRow(4);
  assert.equal(luziania.getCell(2).value, "Luziânia");
  assert.equal(luziania.getCell(4).value, 0);
  assert.equal(luziania.getCell(5).value, null);
  assert.equal(luziania.getCell(6).value, null);

  const goiania = dados.getRow(2);
  assert.equal(goiania.getCell(4).value, 40000);
  assert.equal(goiania.getCell(4).numFmt, "[$-416]#,##0");
  assert.equal(goiania.getCell(5).numFmt, '[$-416]#,##0.00"%"');
  assert.equal(goiania.getCell(6).numFmt, "[$-416]#,##0.0");
  assert.equal(goiania.getCell(3).value, "5208707");
  assert.equal(goiania.getCell(3).numFmt, undefined);

  assert.deepEqual(dados.getRow(3).getCell(1).fill, {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF6F3F2" },
  });

  assert.equal(
    buildReportFilename(documento(), "xlsx"),
    "relatorio-teste-2026-08-17.xlsx",
  );
});

test("o PDF sai paginado, com rodapé numerado e acentuação correta", async () => {
  const doc = await renderReportPdf(documento());
  const paginas = doc.getNumberOfPages();
  assert.ok(paginas >= 1, `esperava ao menos 1 página, veio ${paginas}`);

  const buffer = Buffer.from(await buildPdfBuffer(documento()));
  assert.equal(buffer.subarray(0, 5).toString("latin1"), "%PDF-");

  const conteudo = buffer.toString("latin1");
  assert.ok(conteudo.includes("Goiânia"), "Goiânia saiu acentuado");
  assert.ok(conteudo.includes("Luziânia"), "Luziânia saiu acentuado");
  assert.ok(conteudo.includes("Anápolis"), "Anápolis saiu acentuado");
  assert.ok(conteudo.includes("Trajetória eleitoral"), "título acentuado");
  assert.ok(
    conteudo.includes(`Página 1 de ${paginas}`),
    "o rodapé traz página X de Y",
  );
  assert.ok(conteudo.includes("\u0097"), "travessão de dado ausente presente");
});
