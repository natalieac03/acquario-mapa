/**
 * Scatter % dos válidos (Y) × indicador municipal (X) de um pleito, e o CSV dele.
 * - Exclusões são contadas, nunca silenciosas: sem % dos válidos (denominador não
 *   apurado) -> semPercentual; sem valor do indicador (ou índice inteiro pendente) ->
 *   semIndicador. Em escala log só existe valor com indicador > 0; o resto conta como
 *   sem dado.
 * - O Pearson sai dos MESMOS pares plotados (log10 incluso, na escala log) e só existe
 *   com n >= PEARSON_MIN_N.
 * - Pontos em ordem estável (por nome) para render e CSV determinísticos; o CSV usa o
 *   dialeto do projeto (createCsv).
 */
import type { CandidateContest, ScatterModel, ScatterPoint, StatsIndicator, StatsIndicatorId } from "../../types/candidate/index.ts";
import type { MunicipalityProfile } from "../../types/electorate";
import { getAnalysisMetricValue } from "../analysis/index.ts";
import { createCsv, formatCsvDecimal, type CsvCell } from "../csv.ts";
import { PEARSON_MIN_N, pearson } from "./correlacao.ts";
import { getStatsIndicator } from "./indicadores.ts";

function indicatorAxisValue(
  profile: MunicipalityProfile | undefined,
  indicator: StatsIndicator,
): { raw: number; axis: number } | null {
  if (!profile) return null;
  const raw = getAnalysisMetricValue(profile, indicator.id);
  if (raw === null || !Number.isFinite(raw)) return null;
  if (!indicator.logScale) return { raw, axis: raw };
  if (raw <= 0) return null;
  return { raw, axis: Math.log10(raw) };
}

export function buildScatter(
  contest: CandidateContest,
  indicatorId: StatsIndicatorId,
  profiles: Record<string, MunicipalityProfile> | null,
): ScatterModel {
  const indicator = getStatsIndicator(indicatorId);
  const points: ScatterPoint[] = [];
  let semIndicador = 0;
  let semPercentual = 0;
  for (const [ibge, municipio] of Object.entries(contest.municipios)) {
    if (municipio.percentualValidos === null) {
      semPercentual += 1;
      continue;
    }
    const value = indicatorAxisValue(profiles?.[ibge], indicator);
    if (value === null) {
      semIndicador += 1;
      continue;
    }
    points.push({
      ibgeCode: ibge,
      nome: municipio.nome,
      x: value.axis,
      indicadorValor: value.raw,
      y: municipio.percentualValidos,
      votos: municipio.votos,
    });
  }
  points.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const amostraInsuficiente = points.length < PEARSON_MIN_N;
  return {
    indicator,
    points,
    semIndicador,
    semPercentual,
    pearson: amostraInsuficiente ? null : pearson(points),
    amostraInsuficiente,
  };
}


export function createScatterCsv(model: ScatterModel): string {
  const headers = [
    "Município",
    "Votos",
    "% dos válidos",
    model.indicator.label,
  ];
  const rows: CsvCell[][] = model.points.map((point) => [
    point.nome,
    point.votos,
    formatCsvDecimal(point.y),
    formatCsvDecimal(point.indicadorValor),
  ]);
  return createCsv(headers, rows);
}

export function getScatterCsvFilename(
  contest: CandidateContest,
  indicatorId: StatsIndicatorId,
): string {
  return `estatisticas-${contest.id}-${indicatorId.toLowerCase()}.csv`;
}
