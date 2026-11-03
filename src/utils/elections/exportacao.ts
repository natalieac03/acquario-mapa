/**
 * Saídas do histórico eleitoral no mapa: formato do valor por métrica (votos, %, swing
 * em p.p. com sinal), rótulo das faixas, CSV por município e nome do arquivo.
 * Sem candidatura de comparação, as colunas de comparação saem vazias.
 */
import type { AnalysisBand } from "../../types/analysis";
import type { ElectionMetricId, ElectionModel } from "../../types/elections";
import { createCsv, formatCsvDecimal } from "../csv.ts";
import { formatDecimal, formatInteger, formatPercent } from "../electorate.ts";

export function formatElectionMetricValue(metricId: ElectionMetricId, value: number) {
  if (metricId === "votes") return formatInteger(Math.round(value));
  if (metricId === "swing") {
    const sign = value > 0 ? "+" : "";
    return `${sign}${formatDecimal(value)} p.p.`;
  }
  return formatPercent(value);
}

export function getElectionRangeLabel(
  metricId: ElectionMetricId,
  thresholds: number[],
  band: AnalysisBand,
) {
  const format = (value: number) => formatElectionMetricValue(metricId, value);
  if (band === 0) return `Até ${format(thresholds[0])}`;
  if (band === 4) return `Acima de ${format(thresholds[3])}`;
  return `${format(thresholds[band - 1])} a ${format(thresholds[band])}`;
}

export function createElectionCsv(model: ElectionModel) {
  const comparison = model.comparisonCandidate;
  const rows = model.filteredItems.map((item) => [
    item.municipality.ibgeCode,
    item.municipality.tseCode,
    item.municipality.name,
    model.contest.electionYear,
    model.contest.officeName,
    model.contest.round,
    model.candidate.number,
    model.candidate.ballotName,
    model.candidate.party,
    item.votes,
    item.validVotes,
    formatCsvDecimal(item.sharePct),
    comparison ? model.comparisonContest.electionYear : "",
    comparison?.number ?? "",
    comparison?.ballotName ?? "",
    comparison?.party ?? "",
    comparison ? item.comparisonVotes : "",
    comparison ? formatCsvDecimal(item.comparisonSharePct) : "",
    comparison ? formatCsvDecimal(item.sharePct - item.comparisonSharePct) : "",
    item.winner ? "sim" : "não",
  ]);
  return createCsv(
    [
      "codigo_ibge",
      "codigo_tse",
      "municipio",
      "ano",
      "cargo",
      "turno",
      "numero_candidato",
      "candidato",
      "partido",
      "votos",
      "votos_validos_municipio",
      "participacao_pct",
      "ano_comparacao",
      "numero_candidato_comparacao",
      "candidato_comparacao",
      "partido_comparacao",
      "votos_comparacao",
      "participacao_comparacao_pct",
      "diferenca_pontos_percentuais",
      "liderou_municipio",
    ],
    rows,
  );
}

export function getElectionCsvFilename(model: ElectionModel) {
  const candidate = model.candidate.ballotName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return `historico-tse-${model.contest.electionYear}-${model.contest.officeName.toLowerCase()}-${model.contest.round}t-${candidate}.csv`;
}
