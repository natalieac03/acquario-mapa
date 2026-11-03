/**
 * Formatação e constantes compartilhadas pela narrativa do relatório.
 * - Ranking impresso tem teto de dez linhas (cabem numa página com título e notas); a lista
 *   completa fica no Excel e no CSV. Pequenos múltiplos têm teto de painéis por gráfico:
 *   acima dele a célula fica ilegível.
 * - As fontes distintas dos indicadores saem com a eleitoral na frente, e a chave é o
 *   ENDEREÇO: o Censo 2022 publica vários indicadores na mesma tabela.
 */
import { formatInteger, formatPercent } from "../electorate.ts";
import type { IndicatorMetadata } from "../reportIndicators.ts";
import { columnFormatFromMetric, REPORT_MISSING_TEXT, type ReportSource, type ReportTable } from "../reportModel/index.ts";

export const MAX_LINHAS_RANKING = 10;

export const MAX_PAINEIS = 6;

export const MAX_ROTULOS_NO_GRAFICO = 3;

export const CONVENCOES = [
  "Travessão (—) significa dado não apurado. Zero significa zero apurado — os dois nunca se confundem neste documento.",
  "Município sem denominador não entra na análise valendo zero: fica fora, contado e declarado.",
  "Dado municipal não identifica quem votou: descreve a cidade, não a pessoa.",
  "Associação territorial não é causalidade: o relatório mostra o que aparece junto no território; a explicação para isso não está neste dado.",
  "A lista completa de municípios está na pasta de trabalho em Excel e no CSV; o PDF traz os recortes de leitura.",
];

export function pct(valor: number | null | undefined) {
  return valor === null || valor === undefined || !Number.isFinite(valor)
    ? REPORT_MISSING_TEXT
    : formatPercent(valor);
}

export function inteiro(valor: number | null | undefined) {
  return valor === null || valor === undefined || !Number.isFinite(valor)
    ? REPORT_MISSING_TEXT
    : formatInteger(valor);
}

export function contarMunicipios(quantidade: number) {
  return `${formatInteger(quantidade)} ${quantidade === 1 ? "município" : "municípios"}`;
}

export function valorComUnidade(valor: number, indicator: IndicatorMetadata) {
  const formato = columnFormatFromMetric(indicator.metric.valueFormat);
  const casas = formato.decimals ?? 0;
  const numero = new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  }).format(valor);
  return indicator.metric.unit.trim().startsWith("%")
    ? `${numero}%`
    : `${numero} ${indicator.metric.unit}`.trim();
}

export function fontesUnicas(
  fonteEleitoral: ReportSource,
  indicadores: readonly IndicatorMetadata[],
): Array<{ label: string; url: string }> {
  const todas = [
    { label: fonteEleitoral.label, url: fonteEleitoral.url ?? "" },
    ...indicadores.map((indicator) => ({
      label: indicator.metric.sourceLabel,
      url: indicator.metric.sourceUrl,
    })),
  ].filter((item) => item.url !== "");
  const vistos = new Set<string>();
  return todas.filter((item) => {
    const chave = `${item.label}|${item.url}`;
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
}

export function fonteDoIndicador(indicator: IndicatorMetadata): ReportSource {
  return {
    label: indicator.metric.sourceLabel,
    detail: `${indicator.metric.sourceIndicatorId} · ano de referência ${indicator.metric.referenceYear}`,
    url: indicator.metric.sourceUrl,
  };
}

export function tabelaRanking(input: {
  id: string;
  title: string;
  subtitle: string;
  columns: ReportTable["columns"];
  rows: ReportTable["rows"];
  notes: string[];
  source: ReportSource;
  totalDisponivel: number;
}): ReportTable {
  return {
    id: input.id,
    title: input.title,
    subtitle: input.subtitle,
    columns: input.columns,
    rows: input.rows,
    notes: [
      ...input.notes,
      `Mostrando ${input.rows.length} de ${formatInteger(input.totalDisponivel)} municípios: o PDF é documento de leitura e a lista completa está na pasta em Excel e no CSV.`,
    ],
    source: input.source,
  };
}
