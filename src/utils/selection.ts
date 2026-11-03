/**
 * Recorte territorial (até MAX_TERRITORIAL_SELECTION municípios): seleção, agregados,
 * CSV e o estado compartilhado por URL.
 * - Somas na ordem da lista, o que fixa o arredondamento.
 * - Municípios sem dado etário ficam fora do numerador E do denominador; a lacuna vira
 *   contagem informada, nunca zero.
 * - Alfabetização 15+ é soma de numerador e denominador dos municípios com dado, nunca
 *   média das taxas municipais; sem cobertura o resultado é null.
 */
import type { MunicipalityAgeStructure } from "../types/ageStructure";
import type { MunicipalityLiteracy } from "../types/literacy";
import type { AnalysisState } from "../types/analysis";
import type { MunicipalityProfile } from "../types/electorate";
import type {
  SharedWorkspaceState,
  TerritorialSelectionSummary,
} from "../types/selection";
import { getAnalysisMetricValue, sanitizeAnalysisState } from "./analysis/index.ts";
import { createCsv, formatCsvDecimal } from "./csv.ts";
import { percentage } from "./electorate.ts";

export const MAX_TERRITORIAL_SELECTION = 30;

function nullableCsvDecimal(value: number | null) {
  return value === null ? "" : formatCsvDecimal(value);
}

export function sanitizeTerritorialSelectionIds(
  value: unknown,
  validIds: ReadonlySet<string>,
  maximum = MAX_TERRITORIAL_SELECTION,
) {
  if (!Array.isArray(value)) return [];

  const result: string[] = [];
  for (const item of value) {
    if (
      typeof item === "string" &&
      validIds.has(item) &&
      !result.includes(item)
    ) {
      result.push(item);
    }

    if (result.length >= maximum) break;
  }

  return result;
}

export function toggleTerritorialSelectionId(
  ids: string[],
  id: string,
  maximum = MAX_TERRITORIAL_SELECTION,
) {
  if (ids.includes(id)) return ids.filter((candidate) => candidate !== id);
  if (ids.length >= maximum) return ids;
  return [...ids, id];
}

export function addTerritorialSelectionIds(
  current: string[],
  candidates: string[],
  validIds: ReadonlySet<string>,
  maximum = MAX_TERRITORIAL_SELECTION,
) {
  return sanitizeTerritorialSelectionIds(
    [...current, ...candidates],
    validIds,
    maximum,
  );
}

function somar<T>(itens: readonly T[], valor: (item: T) => number) {
  return itens.reduce((total, item) => total + valor(item), 0);
}

function agregadoEtario(municipalities: MunicipalityProfile[]) {
  const withAge = municipalities.filter(
    (
      municipality,
    ): municipality is MunicipalityProfile & {
      age: MunicipalityAgeStructure;
    } => municipality.age !== null,
  );
  return {
    comDado: withAge.length,
    population16Plus: somar(withAge, (municipality) => municipality.age.population16Plus),
    electorateWithAge: somar(withAge, (municipality) => municipality.electorate),
    population16to24: somar(
      withAge,
      (municipality) => municipality.age.bands.a16to17 + municipality.age.bands.a18to24,
    ),
    population60Plus: somar(withAge, (municipality) => municipality.age.bands.a60plus),
  };
}

function agregadoDeAlfabetizacao(municipalities: MunicipalityProfile[]) {
  const withLiteracy = municipalities.filter(
    (
      municipality,
    ): municipality is MunicipalityProfile & {
      literacy: MunicipalityLiteracy;
    } => municipality.literacy !== null,
  );
  return {
    comDado: withLiteracy.length,
    literate15Plus: somar(withLiteracy, (municipality) => municipality.literacy.literate15Plus),
    population15Plus: somar(withLiteracy, (municipality) => municipality.literacy.population15Plus),
  };
}

function maiorMunicipio(municipalities: MunicipalityProfile[]) {
  return (
    municipalities
      .slice()
      .sort(
        (a, b) =>
          b.electorate - a.electorate ||
          a.name.localeCompare(b.name, "pt-BR"),
      )[0] ?? null
  );
}

const sobre16Mais = (parte: number, population16Plus: number) =>
  population16Plus > 0 ? percentage(parte, population16Plus) : null;

export function aggregateTerritorialSelection(
  municipalities: MunicipalityProfile[],
  stateElectorate: number,
): TerritorialSelectionSummary {
  const electorate = somar(municipalities, (municipality) => municipality.electorate);
  const populationEstimate = somar(
    municipalities,
    (municipality) => municipality.socioeconomic.populationEstimate ?? 0,
  );
  const idade = agregadoEtario(municipalities);
  const alfabetizacao = agregadoDeAlfabetizacao(municipalities);
  const socialName = somar(municipalities, (municipality) => municipality.socialName);

  return {
    municipalityCount: municipalities.length,
    electorate,
    populationEstimate,
    population16Plus: idade.population16Plus,
    electoralPenetrationPct: sobre16Mais(idade.electorateWithAge, idade.population16Plus),
    share16to24Pct: sobre16Mais(idade.population16to24, idade.population16Plus),
    share60PlusPct: sobre16Mais(idade.population60Plus, idade.population16Plus),
    missingAgeCount: municipalities.length - idade.comDado,
    literacyRatePct:
      alfabetizacao.population15Plus > 0
        ? percentage(alfabetizacao.literate15Plus, alfabetizacao.population15Plus)
        : null,
    missingLiteracyCount: municipalities.length - alfabetizacao.comDado,
    stateSharePct: percentage(electorate, stateElectorate),
    biometricsPct: percentage(somar(municipalities, (municipality) => municipality.biometrics), electorate),
    disabilityPct: percentage(
      somar(municipalities, (municipality) => municipality.registeredDisability),
      electorate,
    ),
    femalePct: percentage(somar(municipalities, (municipality) => municipality.gender.female), electorate),
    socialNamePerTenThousand:
      electorate > 0 ? (socialName / electorate) * 10_000 : 0,
    largestMunicipality: maiorMunicipio(municipalities),
  };
}

const CABECALHO_DO_RECORTE = [
  "ano",
  "codigo_ibge",
  "codigo_tse",
  "municipio",
  "eleitorado_total",
  "participacao_estado_percentual",
  "biometria_percentual",
  "deficiencia_cadastrada_percentual",
  "mulheres_percentual",
  "nome_social_por_10_mil",
  "zonas_informadas_no_municipio",
  "ranking_eleitorado_estado",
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

function linhaDoRecorte(municipality: MunicipalityProfile, year: number) {
  return [
    year,
    municipality.ibgeCode,
    municipality.tseCode,
    municipality.name,
    municipality.electorate,
    formatCsvDecimal(municipality.stateSharePct),
    formatCsvDecimal(municipality.biometricsPct),
    formatCsvDecimal(
      percentage(municipality.registeredDisability, municipality.electorate),
    ),
    formatCsvDecimal(
      percentage(municipality.gender.female, municipality.electorate),
    ),
    formatCsvDecimal(
      (municipality.socialName / municipality.electorate) * 10_000,
    ),
    municipality.zoneCount,
    municipality.stateRank,
    nullableCsvDecimal(municipality.socioeconomic.populationEstimate),
    nullableCsvDecimal(municipality.socioeconomic.censusPopulation),
    nullableCsvDecimal(municipality.socioeconomic.populationDensity),
    nullableCsvDecimal(municipality.socioeconomic.gdpPerCapita),
    nullableCsvDecimal(municipality.socioeconomic.schoolAttendance),
    nullableCsvDecimal(municipality.socioeconomic.occupiedPopulation),
    nullableCsvDecimal(municipality.socioeconomic.formalAverageSalary),
    nullableCsvDecimal(municipality.socioeconomic.adequateSanitation),
    nullableCsvDecimal(municipality.socioeconomic.lowIncomePopulation),
    nullableCsvDecimal(getAnalysisMetricValue(municipality, "population16Plus")),
    nullableCsvDecimal(
      getAnalysisMetricValue(municipality, "electoralPenetration"),
    ),
    nullableCsvDecimal(getAnalysisMetricValue(municipality, "share16to24")),
    nullableCsvDecimal(getAnalysisMetricValue(municipality, "share60Plus")),
    nullableCsvDecimal(
      getAnalysisMetricValue(municipality, "literacyRate15Plus"),
    ),
  ];
}

export function createTerritorialSelectionCsv(
  municipalities: MunicipalityProfile[],
  year: number,
) {
  const rows = municipalities
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
    .map((municipality) => linhaDoRecorte(municipality, year));
  return createCsv(CABECALHO_DO_RECORTE, rows);
}

export function getTerritorialSelectionCsvFilename() {
  return "acqr-recorte-territorial-tse2026-ibge.csv";
}

export function createSharedWorkspaceUrl(
  currentUrl: string,
  analysisState: AnalysisState,
  selectionIds: string[],
) {
  const url = new URL(currentUrl);
  url.search = "";
  url.hash = "";
  url.searchParams.set("acqr", "1");
  url.searchParams.set("metric", analysisState.metricId);
  url.searchParams.set("bands", analysisState.activeBands.join(","));
  url.searchParams.set("order", analysisState.sortDirection);
  url.searchParams.set(
    "territories",
    selectionIds.slice(0, MAX_TERRITORIAL_SELECTION).join(","),
  );
  return url.toString();
}

export function parseSharedWorkspaceUrl(
  value: string,
  validIds: ReadonlySet<string>,
): SharedWorkspaceState | null {
  try {
    const url = new URL(value);
    if (url.searchParams.get("acqr") !== "1") return null;

    const rawBands = (url.searchParams.get("bands") ?? "")
      .split(",")
      .filter(Boolean)
      .map(Number);
    const analysisState = sanitizeAnalysisState({
      metricId: url.searchParams.get("metric"),
      activeBands: rawBands,
      sortDirection: url.searchParams.get("order"),
    });
    const selectionIds = sanitizeTerritorialSelectionIds(
      (url.searchParams.get("territories") ?? "")
        .split(",")
        .filter(Boolean),
      validIds,
    );

    return { analysisState, selectionIds };
  } catch {
    return null;
  }
}
