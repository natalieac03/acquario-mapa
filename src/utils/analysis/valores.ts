/**
 * Valor e formato de cada métrica da análise para um município.
 * - Indicador socioeconômico é lido direto do snapshot do IBGE; sem dado é null.
 * - Frações da população 16+ e alfabetização: município sem estrutura etária, dado
 *   pendente ou sem cobertura fica null, nunca zero.
 * - As tabelas de leitor e formato só valem por entrada própria: id desconhecido
 *   (inclusive chave herdada do protótipo) cai no padrão, que é o eleitorado, em inteiro
 *   (como as contagens: eleitorado, população, eleitores por zona).
 */
import type { AnalysisMetricId } from "../../types/analysis";
import type { MunicipalityProfile } from "../../types/electorate";
import { formatCurrency, formatDecimal, formatInteger, formatPercent, percentage } from "../electorate.ts";

type Leitor = (municipality: MunicipalityProfile) => number | null;

const doSnapshot =
  (campo: keyof MunicipalityProfile["socioeconomic"]): Leitor =>
  (municipality) =>
    municipality.socioeconomic[campo];

const partilhaDe16Mais =
  (parte: (bands: NonNullable<MunicipalityProfile["age"]>["bands"]) => number): Leitor =>
  (municipality) => {
    const age = municipality.age;
    if (!age || age.population16Plus === 0) return null;
    return (parte(age.bands) / age.population16Plus) * 100;
  };

const LEITOR_DA_METRICA: Partial<Record<AnalysisMetricId, Leitor>> = {
  biometrics: (municipality) => municipality.biometricsPct,
  disability: (municipality) =>
    percentage(municipality.registeredDisability, municipality.electorate),
  female: (municipality) => percentage(municipality.gender.female, municipality.electorate),
  socialName: (municipality) => (municipality.socialName / municipality.electorate) * 10_000,
  electorsPerZone: (municipality) => municipality.electorate / Math.max(1, municipality.zoneCount),
  population16Plus: (municipality) => municipality.age?.population16Plus ?? null,
  electoralPenetration: (municipality) => {
    const population16Plus = municipality.age?.population16Plus ?? null;
    if (population16Plus === null || population16Plus === 0) return null;
    return (municipality.electorate / population16Plus) * 100;
  },
  share16to24: partilhaDe16Mais((bands) => bands.a16to17 + bands.a18to24),
  share60Plus: partilhaDe16Mais((bands) => bands.a60plus),
  literacyRate15Plus: (municipality) => {
    const literacy = municipality.literacy;
    if (!literacy || literacy.population15Plus === 0) return null;
    return (literacy.literate15Plus / literacy.population15Plus) * 100;
  },
  populationEstimate: doSnapshot("populationEstimate"),
  censusPopulation: doSnapshot("censusPopulation"),
  populationDensity: doSnapshot("populationDensity"),
  gdpPerCapita: doSnapshot("gdpPerCapita"),
  schoolAttendance: doSnapshot("schoolAttendance"),
  occupiedPopulation: doSnapshot("occupiedPopulation"),
  formalAverageSalary: doSnapshot("formalAverageSalary"),
  adequateSanitation: doSnapshot("adequateSanitation"),
  lowIncomePopulation: doSnapshot("lowIncomePopulation"),
};

function daTabela<V>(tabela: Partial<Record<AnalysisMetricId, V>>, chave: AnalysisMetricId): V | undefined {
  return Object.hasOwn(tabela, chave) ? tabela[chave] : undefined;
}

export function getAnalysisMetricValue(
  municipality: MunicipalityProfile,
  metricId: AnalysisMetricId,
): number | null {
  const leitor = daTabela(LEITOR_DA_METRICA, metricId);
  return leitor ? leitor(municipality) : municipality.electorate;
}

const comoPercentual = (value: number) => formatPercent(value);

const FORMATO_DA_METRICA: Partial<Record<AnalysisMetricId, (value: number) => string>> = {
  biometrics: comoPercentual,
  disability: comoPercentual,
  female: comoPercentual,
  schoolAttendance: comoPercentual,
  occupiedPopulation: comoPercentual,
  adequateSanitation: comoPercentual,
  lowIncomePopulation: comoPercentual,
  electoralPenetration: comoPercentual,
  share16to24: comoPercentual,
  share60Plus: comoPercentual,
  literacyRate15Plus: comoPercentual,
  socialName: (value) => `${formatDecimal(value)} / 10 mil`,
  populationDensity: (value) => `${formatDecimal(value)} hab./km²`,
  gdpPerCapita: (value) => formatCurrency(value),
  formalAverageSalary: (value) => `${formatDecimal(value)} salários mínimos`,
};

export function formatAnalysisMetricValue(
  metricId: AnalysisMetricId,
  value: number | null,
) {
  if (value === null || !Number.isFinite(value)) return "Sem dado";
  const formato = daTabela(FORMATO_DA_METRICA, metricId);
  return formato ? formato(value) : formatInteger(Math.round(value));
}
