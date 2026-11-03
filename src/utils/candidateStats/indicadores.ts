/**
 * Indicadores municipais do cruzamento: subconjunto dos da aba Análise, com rótulos e
 * descrições de ANALYSIS_METRICS (mesma redação em toda a aplicação); o cálculo de cada
 * um é REUSADO via getAnalysisMetricValue, não reimplementado.
 * - buildStatsProfiles: null enquanto o eleitorado for placeholder ("pendente" ou vazio);
 *   Censo pendente só deixa null o que depende dele; município com eleitorado zerado fica
 *   fora (não pode ser denominador).
 * - Socioeconômico entra do snapshot REAL; placeholder "pendente" ou mapa vazio (a espera
 *   pelo `gerar_dados.sh`) contam como ausência e os campos ficam null, jamais zero.
 * - Campos do eleitorado que o insumo não traz (zonas, biometria, deficiência, nome
 *   social) ficam 0 só pelo shape de MunicipalityProfile; hasStatsElectorateField
 *   distingue "0 apurado" de "ausente" (sem isso, "0% de biometria" em todo município
 *   entraria em correlação) e reportDataset.ts a consulta. Zero zonas não é denominador.
 */
import type { StatsIndicator, StatsElectorateMunicipio, StatsIndicatorId, StatsIndicatorSource } from "../../types/candidate/index.ts";
import type { MunicipalityProfile } from "../../types/electorate";
import { getAnalysisMetric } from "../analysis/index.ts";

const STATS_INDICATOR_IDS: StatsIndicatorId[] = [
  "female",
  "literacyRate15Plus",
  "share60Plus",
  "electoralPenetration",
  "electorate",
];

export const STATS_INDICATORS: StatsIndicator[] = STATS_INDICATOR_IDS.map(
  (id) => {
    const metric = getAnalysisMetric(id);
    return {
      id,
      label: metric.label,
      shortLabel: metric.shortLabel,
      description: metric.description,
      unit: metric.unit,
      logScale: id === "electorate",
    };
  },
);

export function getStatsIndicator(id: StatsIndicatorId): StatsIndicator {
  return (
    STATS_INDICATORS.find((indicator) => indicator.id === id) ??
    STATS_INDICATORS[0]
  );
}

const SOCIOECONOMIC_AUSENTE: MunicipalityProfile["socioeconomic"] = {
  populationEstimate: null,
  censusPopulation: null,
  populationDensity: null,
  gdpPerCapita: null,
  schoolAttendance: null,
  occupiedPopulation: null,
  formalAverageSalary: null,
  adequateSanitation: null,
  lowIncomePopulation: null,
};

export function hasSocioeconomicSnapshot(
  source: StatsIndicatorSource,
): source is StatsIndicatorSource & {
  socioeconomic: NonNullable<StatsIndicatorSource["socioeconomic"]>;
} {
  const snapshot = source.socioeconomic;
  return (
    !!snapshot &&
    snapshot.metadata.status !== "pendente" &&
    Object.keys(snapshot.municipalities).length > 0
  );
}

type SnapshotSocioeconomico = NonNullable<StatsIndicatorSource["socioeconomic"]>["municipalities"];

function perfilDoMunicipio(
  ibge: string,
  municipio: StatsElectorateMunicipio,
  source: StatsIndicatorSource,
  socioeconomic: SnapshotSocioeconomico | null,
): MunicipalityProfile {
  return {
    ibgeCode: ibge,
    tseCode: "",
    name: municipio.name,
    electorate: municipio.electorate,
    stateSharePct: 0,
    stateRank: 0,
    zoneCount: municipio.zoneCount ?? 0,
    biometrics: 0,
    biometricsPct: municipio.biometricsPct ?? 0,
    registeredDisability: municipio.registeredDisability ?? 0,
    socialName: municipio.socialName ?? 0,
    topAgeGroup: { label: "", electorate: 0, percentage: 0 },
    gender: municipio.gender,
    socioeconomic: socioeconomic?.[ibge]?.values ?? SOCIOECONOMIC_AUSENTE,
    age: source.age.municipalities[ibge] ?? null,
    literacy: source.literacy.municipalities[ibge] ?? null,
  };
}

export function buildStatsProfiles(
  source: StatsIndicatorSource,
): Record<string, MunicipalityProfile> | null {
  const entries = Object.entries(source.electorate.municipalities);
  if (source.electorate.metadata.status === "pendente" || entries.length === 0) {
    return null;
  }
  const socioeconomic = hasSocioeconomicSnapshot(source)
    ? source.socioeconomic.municipalities
    : null;
  const profiles: Record<string, MunicipalityProfile> = {};
  for (const [ibge, municipio] of entries) {
    if (municipio.electorate <= 0) continue;
    profiles[ibge] = perfilDoMunicipio(ibge, municipio, source, socioeconomic);
  }
  return Object.keys(profiles).length > 0 ? profiles : null;
}

export type StatsElectorateField =
  | "zoneCount"
  | "biometricsPct"
  | "registeredDisability"
  | "socialName";

export function hasStatsElectorateField(
  municipio: StatsElectorateMunicipio | undefined,
  field: StatsElectorateField,
): boolean {
  if (!municipio) return false;
  const valor = municipio[field];
  if (valor === undefined || !Number.isFinite(valor)) return false;
  return field !== "zoneCount" || valor > 0;
}
