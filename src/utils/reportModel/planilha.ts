/**
 * Plano da pasta de trabalho do Excel: larguras de coluna, capa e abas.
 * - Largura em caracteres pelo CONTEÚDO já formatado ("1.234.567" ocupa 9, não 7); o
 *   cabeçalho conta com folga porque vai em negrito.
 * - A capa traz título, candidatura, estado, data/hora da geração, a fonte de CADA aba e,
 *   explicitamente, o que NÃO foi gerado. A ausência é declarada, nunca preenchida com
 *   exemplo: quem abre precisa saber que o conjunto não existe nesta instalação, e não
 *   concluir que a candidata não teve voto ali.
 * - O plano completo é o objeto que os testes verificam: o renderer de exceljs só o traduz
 *   para chamadas da biblioteca, sem decidir nada.
 */
import { buildReportFilename, formatGeneratedAt, resolveSheetNames } from "./arquivos.ts";
import { formatReportCell, getExcelNumberFormat } from "./celulas.ts";
import type { ReportDocument, ReportTable } from "./tipos.ts";

const LARGURA_MINIMA = 11;

const LARGURA_MAXIMA = 46;

export function computeColumnWidths(table: ReportTable) {
  return table.columns.map((column, indice) => {
    let maior = column.header.length + 3;
    for (const row of table.rows) {
      const texto = formatReportCell(row[indice] ?? null, column);
      if (texto.length > maior) maior = texto.length;
    }
    return Math.min(LARGURA_MAXIMA, Math.max(LARGURA_MINIMA, maior + 2));
  });
}

export type CoverBlock =
  | { kind: "titulo"; text: string }
  | { kind: "subtitulo"; text: string }
  | { kind: "campo"; label: string; value: string }
  | { kind: "secao"; text: string }
  | { kind: "tabela"; headers: string[]; rows: string[][] }
  | { kind: "nota"; text: string };

export function buildCoverBlocks(doc: ReportDocument): CoverBlock[] {
  const sheetNames = resolveSheetNames(doc.tables.map((table) => table.title));
  const blocks: CoverBlock[] = [
    { kind: "titulo", text: doc.title },
    { kind: "subtitulo", text: doc.subtitle },
    { kind: "campo", label: "Candidatura", value: doc.candidatura },
    { kind: "campo", label: "Estado", value: doc.estado },
    { kind: "campo", label: "Recorte", value: doc.scope },
    {
      kind: "campo",
      label: "Gerado em",
      value: formatGeneratedAt(doc.generatedAt),
    },
  ];

  if (doc.highlights.length > 0) {
    blocks.push({ kind: "secao", text: "Números do recorte" });
    blocks.push({
      kind: "tabela",
      headers: ["Indicador", "Valor", "Observação"],
      rows: doc.highlights.map((item) => [
        item.label,
        item.value,
        item.note ?? "",
      ]),
    });
  }

  blocks.push({ kind: "secao", text: "Procedência dos dados" });
  blocks.push({
    kind: "tabela",
    headers: ["Aba", "Conjunto", "Fonte", "Recorte da fonte", "Endereço"],
    rows: doc.tables.map((table, indice) => [
      sheetNames[indice],
      table.title,
      table.source.label,
      table.source.detail ?? "",
      table.source.url ?? "",
    ]),
  });

  if (doc.omitted.length > 0) {
    blocks.push({ kind: "secao", text: "Conjuntos não gerados" });
    blocks.push({
      kind: "tabela",
      headers: ["Conjunto", "Por que não está neste arquivo"],
      rows: doc.omitted.map((item) => [item.title, item.reason]),
    });
  }

  blocks.push({ kind: "nota", text: doc.attribution });
  blocks.push({
    kind: "nota",
    text: "Célula vazia significa dado não apurado. Zero significa zero apurado — os dois nunca se confundem neste arquivo.",
  });
  return blocks;
}

export type WorkbookSheetPlan =
  | { kind: "capa"; name: string; blocks: CoverBlock[] }
  | {
      kind: "dados";
      name: string;
      table: ReportTable;
      widths: number[];
      numberFormats: Array<string | null>;
    };

export type WorkbookPlan = {
  filename: string;
  title: string;
  creator: string;
  generatedAt: Date;
  sheets: WorkbookSheetPlan[];
};

export const COVER_SHEET_NAME = "Capa e fontes";

export function buildWorkbookPlan(doc: ReportDocument): WorkbookPlan {
  const nomes = resolveSheetNames(doc.tables.map((table) => table.title));
  return {
    filename: buildReportFilename(doc, "xlsx"),
    title: doc.title,
    creator: `${doc.candidatura} · ${doc.estado}`,
    generatedAt: doc.generatedAt,
    sheets: [
      { kind: "capa", name: COVER_SHEET_NAME, blocks: buildCoverBlocks(doc) },
      ...doc.tables.map((table, indice): WorkbookSheetPlan => ({
        kind: "dados",
        name: nomes[indice],
        table,
        widths: computeColumnWidths(table),
        numberFormats: table.columns.map((column) =>
          getExcelNumberFormat(column),
        ),
      })),
    ],
  };
}
