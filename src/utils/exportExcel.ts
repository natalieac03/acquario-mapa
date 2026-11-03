/**
 * Pasta de trabalho .xlsx: traduz o plano (reportModel) em chamadas do exceljs.
 * Nenhuma decisão de conteúdo mora aqui; teste de conteúdo olha o PLANO.
 * - exceljs e não SheetJS: a versão comunitária do SheetJS não escreve estilo de célula
 *   (`cellStyles` é do build pago). Carregado por IMPORT DINÂMICO (~940 kB minificados,
 *   baixados só ao clicar em "Excel"); no navegador o Vite entrega o UMD sob `default`,
 *   no Node o interop de CJS expõe os dois.
 * - Paleta da campanha em ARGB, como o OOXML exige; zebra discreta nas linhas pares.
 * - AUSÊNCIA É CÉLULA VAZIA: null viraria zero e a coluna somaria a mentira; na capa,
 *   string vazia ("sem endereço publicado") não vira traço que pareça dado.
 * - A capa sai em paisagem com ajuste à largura: são cinco colunas largas e, sem isso,
 *   a impressão joga as três últimas para páginas soltas.
 * - exportReportAsExcel resolve false sem nenhuma linha: arquivo vazio é pior que nenhum.
 */
import type { Workbook, Worksheet } from "exceljs";
import { downloadBlobFile } from "./browser.ts";
import {
  buildWorkbookPlan,
  formatGeneratedAt,
  isNumericColumn,
  type CoverBlock,
  type ReportDocument,
  type ReportTable,
  type WorkbookPlan,
} from "./reportModel/index.ts";


const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const VERMELHO = "FFC1121F";
const VERMELHO_CLARO = "FFF0433B";
const SUPERFICIE_ALT = "FFF6F3F2";
const TINTA = "FF201B1A";
const TINTA_SUAVE = "FF554E4C";
const TINTA_FRACA = "FF6E6560";
const BRANCO = "FFFFFFFF";

type ExcelModule = { Workbook: new () => Workbook };

async function loadExcel(): Promise<ExcelModule> {
  const mod = (await import("exceljs")) as unknown as {
    default?: ExcelModule;
  } & ExcelModule;
  return mod.default ?? mod;
}

type EscritorDeBloco<K extends CoverBlock["kind"]> = (
  sheet: Worksheet,
  block: Extract<CoverBlock, { kind: K }>,
  linha: number,
) => number;

const escreverTitulo: EscritorDeBloco<"titulo"> = (sheet, block, linha) => {
  const cell = sheet.getCell(linha, 1);
  cell.value = block.text;
  cell.font = { name: "Calibri", size: 22, bold: true, color: { argb: VERMELHO } };
  sheet.getRow(linha).height = 30;
  sheet.mergeCells(linha, 1, linha, 5);
  return linha + 1;
};

const escreverSubtitulo: EscritorDeBloco<"subtitulo"> = (sheet, block, linha) => {
  const cell = sheet.getCell(linha, 1);
  cell.value = block.text;
  cell.font = { name: "Calibri", size: 12, color: { argb: TINTA_SUAVE } };
  sheet.mergeCells(linha, 1, linha, 5);
  return linha + 2;
};

const escreverCampo: EscritorDeBloco<"campo"> = (sheet, block, linha) => {
  const rotulo = sheet.getCell(linha, 1);
  rotulo.value = block.label;
  rotulo.font = { name: "Calibri", size: 11, bold: true, color: { argb: TINTA_FRACA } };
  const valor = sheet.getCell(linha, 2);
  valor.value = block.value;
  valor.font = { name: "Calibri", size: 11, color: { argb: TINTA } };
  sheet.mergeCells(linha, 2, linha, 5);
  return linha + 1;
};

const escreverSecao: EscritorDeBloco<"secao"> = (sheet, block, linhaAtual) => {
  const linha = linhaAtual + 1;
  const cell = sheet.getCell(linha, 1);
  cell.value = block.text;
  cell.font = { name: "Calibri", size: 13, bold: true, color: { argb: VERMELHO } };
  sheet.mergeCells(linha, 1, linha, 5);
  return linha + 1;
};

const escreverTabela: EscritorDeBloco<"tabela"> = (sheet, block, linhaAtual) => {
  let linha = linhaAtual;
  block.headers.forEach((header, indice) => {
    const cell = sheet.getCell(linha, indice + 1);
    cell.value = header;
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: BRANCO } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: VERMELHO },
    };
    cell.alignment = { vertical: "middle" };
  });
  linha += 1;
  for (const row of block.rows) {
    row.forEach((valor, indice) => {
      const cell = sheet.getCell(linha, indice + 1);
      cell.value = valor === "" ? null : valor;
      cell.font = { name: "Calibri", size: 10, color: { argb: TINTA } };
      cell.alignment = { vertical: "top", wrapText: true };
    });
    linha += 1;
  }
  return linha + 1;
};

const escreverNota: EscritorDeBloco<"nota"> = (sheet, block, linha) => {
  const nota = sheet.getCell(linha, 1);
  nota.value = block.text;
  nota.font = { name: "Calibri", size: 9, italic: true, color: { argb: TINTA_FRACA } };
  sheet.mergeCells(linha, 1, linha, 5);
  nota.alignment = { wrapText: true, vertical: "top" };
  return linha + 1;
};

const ESCRITOR_DO_BLOCO: { [K in CoverBlock["kind"]]: EscritorDeBloco<K> } = {
  titulo: escreverTitulo,
  subtitulo: escreverSubtitulo,
  campo: escreverCampo,
  secao: escreverSecao,
  tabela: escreverTabela,
  nota: escreverNota,
};

const MARGENS_DE_IMPRESSAO = {
  left: 0.4,
  right: 0.4,
  top: 0.6,
  bottom: 0.6,
  header: 0.3,
  footer: 0.3,
};

function aplicarCapa(sheet: Worksheet, blocks: CoverBlock[]) {
  sheet.pageSetup = {
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { ...MARGENS_DE_IMPRESSAO },
  };
  sheet.columns = [
    { width: 34 },
    { width: 42 },
    { width: 34 },
    { width: 38 },
    { width: 46 },
  ];
  let linha = 1;
  for (const block of blocks) {
    const escrever = ESCRITOR_DO_BLOCO[block.kind] as EscritorDeBloco<typeof block.kind>;
    linha = escrever(sheet, block, linha);
  }
}

function aplicarCabecalho(sheet: Worksheet, table: ReportTable) {
  const header = sheet.getRow(1);
  table.columns.forEach((column, indice) => {
    const cell = header.getCell(indice + 1);
    cell.value = column.header;
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: BRANCO } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: VERMELHO },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: isNumericColumn(column) ? "right" : "left",
      wrapText: true,
    };
    cell.border = { bottom: { style: "thin", color: { argb: VERMELHO_CLARO } } };
  });
  header.height = 30;
}

function aplicarLinhas(sheet: Worksheet, table: ReportTable, numberFormats: Array<string | null>) {
  table.rows.forEach((row, indiceLinha) => {
    const excelRow = sheet.getRow(indiceLinha + 2);
    table.columns.forEach((column, indiceColuna) => {
      const valor = row[indiceColuna] ?? null;
      const cell = excelRow.getCell(indiceColuna + 1);
      cell.value = valor === null || valor === "" ? null : valor;
      const formato = numberFormats[indiceColuna];
      if (formato && typeof valor === "number") cell.numFmt = formato;
      cell.font = { name: "Calibri", size: 10, color: { argb: TINTA } };
      cell.alignment = {
        vertical: "middle",
        horizontal: isNumericColumn(column) ? "right" : "left",
      };
      if (indiceLinha % 2 === 1) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: SUPERFICIE_ALT },
        };
      }
    });
  });
}

function aplicarDados(
  sheet: Worksheet,
  table: ReportTable,
  widths: number[],
  numberFormats: Array<string | null>,
) {
  sheet.columns = widths.map((width) => ({ width }));
  aplicarCabecalho(sheet, table);
  aplicarLinhas(sheet, table, numberFormats);

  sheet.views = [{ state: "frozen", ySplit: 1 }];
  if (table.columns.length > 0) {
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: table.columns.length },
    };
  }

  sheet.pageSetup = {
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: "1:1",
    margins: { ...MARGENS_DE_IMPRESSAO },
  };
  const fonte = [table.source.label, table.source.detail]
    .filter(Boolean)
    .join(" · ");
  sheet.headerFooter = {
    oddHeader: `&L&"Calibri,Bold"${table.title}&R&"Calibri,Regular"${table.subtitle ?? ""}`,
    oddFooter: `&L&"Calibri,Regular"&8${fonte}&RPágina &P de &N`,
  };
}

export async function renderWorkbook(plan: WorkbookPlan): Promise<Workbook> {
  const Excel = await loadExcel();
  const workbook = new Excel.Workbook();
  workbook.creator = plan.creator;
  workbook.lastModifiedBy = plan.creator;
  workbook.created = plan.generatedAt;
  workbook.modified = plan.generatedAt;
  workbook.title = plan.title;
  workbook.description = `Gerado em ${formatGeneratedAt(plan.generatedAt)}`;

  for (const sheetPlan of plan.sheets) {
    const sheet = workbook.addWorksheet(sheetPlan.name, {
      properties: { tabColor: { argb: VERMELHO } },
    });
    if (sheetPlan.kind === "capa") {
      aplicarCapa(sheet, sheetPlan.blocks);
    } else {
      aplicarDados(
        sheet,
        sheetPlan.table,
        sheetPlan.widths,
        sheetPlan.numberFormats,
      );
    }
  }
  return workbook;
}

export async function buildWorkbookBuffer(
  doc: ReportDocument,
): Promise<ArrayBuffer> {
  const workbook = await renderWorkbook(buildWorkbookPlan(doc));
  return (await workbook.xlsx.writeBuffer()) as ArrayBuffer;
}

export async function exportReportAsExcel(doc: ReportDocument): Promise<boolean> {
  const plan = buildWorkbookPlan(doc);
  if (plan.sheets.every((sheet) => sheet.kind === "capa")) return false;
  const buffer = await buildWorkbookBuffer(doc);
  downloadBlobFile(new Blob([buffer], { type: XLSX_MIME }), plan.filename);
  return true;
}
