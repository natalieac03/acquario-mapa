/**
 * Tipos do modelo de relatório: a pasta (lista de TABELAS que o Excel lê) e a projeção
 * `sections` que o PDF imprime, declarativa e sem DOM (testável sem abrir um PDF).
 * - Célula `null` é dado ausente, nunca 0 em saída alguma; cartão sem dado mostra
 *   REPORT_MISSING_TEXT; omissão declara o que NÃO entrou, nunca é preenchida; toda
 *   tabela traz procedência, para o número ser rastreável fora da tela.
 * - `numero` (ano, turno, posição, código) não leva separador de milhar; casas sempre
 *   declaradas (padrão 1); `pdfHidden` = coluna só da planilha (códigos, denominadores):
 *   20 colunas em A4 viram tabela ilegível.
 * - Gráfico é ESPECIFICAÇÃO vetorial no jsPDF (texto pesquisável, sem PNG de 2 MB); só o
 *   mapa é imagem raster. Eixo com rótulo e unidade; `description` OBRIGATÓRIA (preto e
 *   branco, leitor de tela); sem dado em cinza e declarado; quadrante com nome do corte.
 * - Variante completo/resumido muda só o que entra no papel, nunca um número; a marca vai
 *   na CAPA. `sections` vazio = só tabelas; anexo municipal DESLIGADO por padrão.
 */
export type ReportColumnFormat =
  | "texto"
  | "inteiro"
  | "numero"
  | "decimal"
  | "percentual";

export type ReportColumn = {
  header: string;
  format: ReportColumnFormat;
  decimals?: number;
  pdfHidden?: boolean;
};

export type ReportCell = string | number | null;

export type ReportSource = {
  label: string;
  detail?: string;
  url?: string;
};

export type ReportTable = {
  id: string;
  title: string;
  subtitle?: string;
  columns: ReportColumn[];
  rows: ReportCell[][];
  notes?: string[];
  source: ReportSource;
};

export type ReportHighlight = {
  label: string;
  value: string;
  note?: string;
};

export type ReportOmission = { title: string; reason: string };

export type ReportImage = {
  title: string;
  dataUrl: string;
  aspectRatio: number;
  caption?: string;
};

export type ReportAxisSpec = {
  label: string;
  unit: string;
  scale?: "linear" | "log10";
  decimals?: number;
  min?: number;
  max?: number;
  inverted?: boolean;
};

export type ReportScatterPoint = {
  label: string;
  x: number;
  y: number;
  weight?: number | null;
  callout?: boolean;
};

export type ReportBarItem = {
  label: string;
  value: number | null;
  note?: string;
  step?: number;
};

export type ReportBoxSeries = {
  label: string;
  values: number[];
  note?: string;
  step?: number;
};

export type ReportQuadrantCell = {
  label: string;
  count: number;
  items: string[];
  limite: number;
  xAcima: boolean;
  yAcima: boolean;
};

export type ReportParetoPoint = {
  posicao: number;
  label: string;
  participacaoPct: number;
  acumuladoPct: number;
};

export type ReportParetoMark = {
  posicao: number;
  acumuladoPct: number;
  label: string;
};

export type ReportPanelSpec =
  | {
      kind: "tira";
      values: number[];
      axis: ReportAxisSpec;
    }
  | {
      kind: "dispersaoMini";
      points: ReportScatterPoint[];
      x: ReportAxisSpec;
      y: ReportAxisSpec;
    };

export type ReportPanel = {
  title: string;
  subtitle?: string;
  semDado?: number;
  note?: string;
  spec: ReportPanelSpec;
};

export type ReportChartSpec =
  | {
      kind: "dispersao";
      points: ReportScatterPoint[];
      x: ReportAxisSpec;
      y: ReportAxisSpec;
      tendencia?: boolean;
      pesoLabel?: string;
    }
  | { kind: "barras"; items: ReportBarItem[]; axis: ReportAxisSpec }
  | { kind: "boxplot"; series: ReportBoxSeries[]; axis: ReportAxisSpec }
  | {
      kind: "quadrantes";
      cells: ReportQuadrantCell[];
      x: ReportAxisSpec;
      y: ReportAxisSpec;
      medianaX: number;
      medianaY: number;
    }
  | {
      kind: "pareto";
      points: ReportParetoPoint[];
      marcos: ReportParetoMark[];
      axis: ReportAxisSpec;
    }
  | { kind: "multiplos"; panels: ReportPanel[]; colunas: number };

export type ReportChartLegendItem = {
  label: string;
  kind: "ponto" | "linha" | "caixa" | "caixaMediana" | "barra";
  step?: number;
  cinza?: boolean;
};

export type ReportChart = {
  id: string;
  title: string;
  subtitle?: string;
  legend: ReportChartLegendItem[];
  description: string;
  semDado?: { count: number; label: string };
  source?: ReportSource;
  plotHeight?: number;
  spec: ReportChartSpec;
};

export type ReportField = { label: string; value: string };

export type ReportBlock =
  | { kind: "subtitulo"; text: string }
  | { kind: "paragrafo"; text: string; tone?: "normal" | "suave" }
  | { kind: "lista"; items: string[] }
  | { kind: "cartoes"; items: ReportHighlight[]; colunas?: 2 | 3 }
  | { kind: "campos"; items: ReportField[]; colunas?: 2 | 3 }
  | { kind: "grafico"; chart: ReportChart }
  | { kind: "imagem"; image: ReportImage }
  | { kind: "tabela"; table: ReportTable; maxRows?: number }
  | { kind: "aviso"; title?: string; text: string }
  | { kind: "fonte"; source: ReportSource; note?: string }
  | { kind: "links"; items: Array<{ label: string; url: string }> };

export type ReportSection = {
  id: string;
  title: string;
  subtitle?: string;
  marker?: string;
  startsNewPage?: boolean;
  blocks: ReportBlock[];
};

export type ReportPdfOptions = {
  incluirAnexoMunicipal?: boolean;
};

export type ReportVariant = "completo" | "resumido";

export type ReportDocument = {
  filenameBase: string;
  title: string;
  subtitle: string;
  variant?: ReportVariant;
  versionBadge?: string;
  scope: string;
  candidatura: string;
  estado: string;
  generatedAt: Date;
  highlights: ReportHighlight[];
  tables: ReportTable[];
  omitted: ReportOmission[];
  images: ReportImage[];
  attribution: string;
  sections?: ReportSection[];
  annexTable?: ReportTable;
};
