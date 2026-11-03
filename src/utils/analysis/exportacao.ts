/**
 * CSV da análise territorial e o nome do arquivo. Indicador ausente sai como célula
 * vazia (null nunca vira zero); a faixa sai de 1 a 5.
 */
import type { AnalysisMetricId, AnalysisModel } from "../../types/analysis";
import { createCsv, formatCsvDecimal } from "../csv.ts";
import { getAnalysisMetric } from "./metricas.ts";
import { getAnalysisMetricValue } from "./valores.ts";

function nullableCsv(value: number | null) {
  return value === null ? "" : formatCsvDecimal(value);
}

export function createAnalysisCsv(model: AnalysisModel) {
  const headers = [
    "ano_referencia_indicador",
    "fonte_indicador",
    "codigo_indicador_fonte",
    "codigo_ibge",
    "codigo_tse",
    "municipio",
    "indicador",
    "valor_indicador",
    "unidade",
    "faixa_quintil",
    "posicao_indicador_estado",
    "eleitorado_total_2026",
    "populacao_estimada_2025",
    "populacao_censo_2022",
    "densidade_demografica_2022",
    "pib_per_capita_2023",
    "escolarizacao_6_a_14_2022_percentual",
    "populacao_ocupada_2022_percentual",
    "salario_formal_medio_2024_salarios_minimos",
    "saneamento_adequado_2022_percentual",
    "renda_baixa_2010_percentual",
    "populacao_16_mais_2022",
    "penetracao_eleitoral_percentual",
    "populacao_16_a_24_2022_percentual",
    "populacao_60_mais_2022_percentual",
    "alfabetizacao_15_mais_2022_percentual",
  ];
  const rows = model.filteredItems.map(({ municipality, value, band, rank }) => [
    model.metric.referenceYear,
    model.metric.source,
    model.metric.sourceIndicatorId,
    municipality.ibgeCode,
    municipality.tseCode,
    municipality.name,
    model.metric.label,
    formatCsvDecimal(value),
    model.metric.unit,
    band + 1,
    rank,
    municipality.electorate,
    nullableCsv(municipality.socioeconomic.populationEstimate),
    nullableCsv(municipality.socioeconomic.censusPopulation),
    nullableCsv(municipality.socioeconomic.populationDensity),
    nullableCsv(municipality.socioeconomic.gdpPerCapita),
    nullableCsv(municipality.socioeconomic.schoolAttendance),
    nullableCsv(municipality.socioeconomic.occupiedPopulation),
    nullableCsv(municipality.socioeconomic.formalAverageSalary),
    nullableCsv(municipality.socioeconomic.adequateSanitation),
    nullableCsv(municipality.socioeconomic.lowIncomePopulation),
    nullableCsv(getAnalysisMetricValue(municipality, "population16Plus")),
    nullableCsv(getAnalysisMetricValue(municipality, "electoralPenetration")),
    nullableCsv(getAnalysisMetricValue(municipality, "share16to24")),
    nullableCsv(getAnalysisMetricValue(municipality, "share60Plus")),
    nullableCsv(getAnalysisMetricValue(municipality, "literacyRate15Plus")),
  ]);

  return createCsv(headers, rows);
}

export function getAnalysisCsvFilename(metricId: AnalysisMetricId) {
  const metric = getAnalysisMetric(metricId);
  return `acqr-analise-${metricId}-${metric.referenceYear}.csv`;
}
