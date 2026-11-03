/**
 * Modelo da camada de cadastros, montado igual nos dois modos: registros sintéticos
 * agregados no navegador (demonstração) ou resumo agregado do servidor ("api").
 * Separar a agregação (contagens por município) da montagem garante que faixas,
 * ranking e ordenação sejam os MESMOS nos dois modos.
 * - Faixa por quantil só dos positivos; ranking com 1 = maior valor.
 * - Filtro base: registros dentro da janela e com fonte e status marcados.
 * - O filtro de geografia vem dos REGISTROS, com comparação normalizada, nunca da lista
 *   de clusters (truncada por privacidade, só alimenta as bolhas do mapa). Seleção sem
 *   correspondência dá lista vazia, estado explícito na interface, em vez de mostrar
 *   todos os registros do município.
 */
import { ALL_ANALYSIS_BANDS, calculateQuantileThresholds, getAnalysisBand } from "../analysis/index.ts";
import type { CampaignRegistration, RegistrationCluster, RegistrationMetricId, RegistrationModel, RegistrationState } from "../../types/registrations";
import type { MunicipalityProfile } from "../../types/electorate";
import { ageInDays, buildClusters, normalizeNeighborhoodKey, resolveReferenceDay } from "./registros.ts";
import { REGISTRATION_METRICS } from "./rotulos.ts";

function metricValue(
  metricId: RegistrationMetricId,
  total: number,
  recent: number,
  electorate: number,
) {
  if (metricId === "recent") return recent;
  if (metricId === "rate") return electorate > 0 ? (total / electorate) * 10_000 : 0;
  return total;
}

export type ContagemMunicipal = {
  total: number;
  recent: number;
  pending: number;
  suppressed: boolean;
};

type AgregadoCadastros = {
  referenceDate: string;
  privacyThreshold: number;
  porMunicipio: Map<string, ContagemMunicipal>;
  filteredRecordCount: number;
  validRecordCount: number;
  recentRecordCount: number;
  pendingRecordCount: number;
  suppressedClusterCount: number;
  suppressedMunicipalityCount: number;
  availableMunicipalities: RegistrationModel["availableMunicipalities"];
  availableClusters: RegistrationCluster[];
  clusters: RegistrationCluster[];
};

type ItemBruto = {
  municipality: MunicipalityProfile;
  total: number;
  recent: number;
  rate: number;
  pending: number;
  value: number;
  suppressed?: true;
};

function itensBrutos(
  agregado: AgregadoCadastros,
  municipalities: MunicipalityProfile[],
  state: RegistrationState,
): ItemBruto[] {
  return municipalities.map((municipality) => {
    const contagem = agregado.porMunicipio.get(municipality.ibgeCode);
    const total = contagem?.total ?? 0;
    const recent = contagem?.recent ?? 0;
    const pending = contagem?.pending ?? 0;
    const rate = municipality.electorate
      ? (total / municipality.electorate) * 10_000
      : 0;
    return {
      municipality,
      total,
      recent,
      rate,
      pending,
      value: metricValue(state.metricId, total, recent, municipality.electorate),
      ...(contagem?.suppressed ? { suppressed: true as const } : {}),
    };
  });
}

function classificar(rawItems: ItemBruto[]) {
  const positiveValues = rawItems.map((item) => item.value).filter((value) => value > 0);
  const thresholds = calculateQuantileThresholds(positiveValues);
  const rankedPositive = rawItems
    .filter((item) => item.value > 0)
    .slice()
    .sort(
      (a, b) =>
        b.value - a.value ||
        a.municipality.name.localeCompare(b.municipality.name, "pt-BR"),
    );
  const rankById = new Map(
    rankedPositive.map((item, index) => [item.municipality.ibgeCode, index + 1]),
  );
  const allItems = rawItems.map((item) => ({
    ...item,
    band: item.value > 0 ? getAnalysisBand(item.value, thresholds) : null,
    rank: rankById.get(item.municipality.ibgeCode) ?? 0,
  }));
  return { thresholds, allItems };
}

export function montarModeloDeCadastros(
  agregado: AgregadoCadastros,
  municipalities: MunicipalityProfile[],
  state: RegistrationState,
): RegistrationModel {
  const { thresholds, allItems } = classificar(itensBrutos(agregado, municipalities, state));
  const activeBandSet = new Set(state.activeBands);
  const filteredItems = allItems
    .filter(
      (item) => item.band !== null && activeBandSet.has(item.band),
    )
    .sort((a, b) => {
      const order =
        state.sortDirection === "desc" ? b.value - a.value : a.value - b.value;
      return order || a.municipality.name.localeCompare(b.municipality.name, "pt-BR");
    });
  const metric =
    REGISTRATION_METRICS.find((item) => item.id === state.metricId) ??
    REGISTRATION_METRICS[0];

  return {
    metricId: state.metricId,
    metricLabel: metric.label,
    metricShortLabel: metric.shortLabel,
    metricDescription: metric.description,
    referenceDate: agregado.referenceDate,
    privacyThreshold: agregado.privacyThreshold,
    filteredRecordCount: agregado.filteredRecordCount,
    validRecordCount: agregado.validRecordCount,
    recentRecordCount: agregado.recentRecordCount,
    pendingRecordCount: agregado.pendingRecordCount,
    coveredMunicipalityCount: allItems.filter((item) => item.total > 0).length,
    suppressedClusterCount: agregado.suppressedClusterCount,
    suppressedMunicipalityCount: agregado.suppressedMunicipalityCount,
    availableMunicipalities: agregado.availableMunicipalities,
    availableClusters: agregado.availableClusters,
    thresholds,
    bandCounts: ALL_ANALYSIS_BANDS.map(
      (band) => allItems.filter((item) => item.band === band).length,
    ),
    allItems,
    filteredItems,
    clusters: agregado.clusters,
  };
}

function registrosDoFiltroBase(
  records: CampaignRegistration[],
  state: RegistrationState,
  reference: Date,
) {
  const sourceSet = new Set(state.sources);
  const statusSet = new Set(state.statuses);
  const maximumAge = state.window === "all" ? Infinity : Number(state.window);
  return records.filter((record) => {
    const age = ageInDays(record.createdAt, reference);
    return (
      age >= 0 &&
      age <= maximumAge &&
      sourceSet.has(record.source) &&
      statusSet.has(record.followUpStatus)
    );
  });
}

function municipiosDisponiveis(records: CampaignRegistration[]) {
  const availableMunicipalityGroups = new Map<string, CampaignRegistration[]>();
  for (const record of records) {
    const group = availableMunicipalityGroups.get(record.municipalityId) ?? [];
    group.push(record);
    availableMunicipalityGroups.set(record.municipalityId, group);
  }
  return Array.from(availableMunicipalityGroups.entries())
    .map(([municipalityId, group]) => ({
      municipalityId,
      municipalityName: group[0].municipalityName,
      count: group.length,
    }))
    .sort((a, b) => a.municipalityName.localeCompare(b.municipalityName, "pt-BR"));
}

function registrosDoRecorte(records: CampaignRegistration[], state: RegistrationState) {
  const neighborhoodKey = state.neighborhood
    ? normalizeNeighborhoodKey(state.neighborhood)
    : null;
  return records.filter(
    (record) =>
      (!state.municipalityId || record.municipalityId === state.municipalityId) &&
      (!neighborhoodKey ||
        normalizeNeighborhoodKey(record.neighborhood) === neighborhoodKey) &&
      (!state.cepPrefix || record.cepPrefix === state.cepPrefix),
  );
}

function contagemPorMunicipio(records: CampaignRegistration[], reference: Date) {
  const porMunicipio = new Map<string, ContagemMunicipal>();
  for (const record of records) {
    const atual = porMunicipio.get(record.municipalityId) ?? {
      total: 0,
      recent: 0,
      pending: 0,
      suppressed: false,
    };
    atual.total += 1;
    if (ageInDays(record.createdAt, reference) <= 30) atual.recent += 1;
    if (record.followUpStatus === "pending") atual.pending += 1;
    porMunicipio.set(record.municipalityId, atual);
  }
  return porMunicipio;
}

// oxlint-disable-next-line max-params -- API pública posicional, chamada assim pelos testes.
export function buildRegistrationModel(
  records: CampaignRegistration[],
  municipalities: MunicipalityProfile[],
  state: RegistrationState,
  referenceDate: string,
  privacyThreshold: number,
): RegistrationModel {
  const reference = resolveReferenceDay(referenceDate, records);
  const baseFilteredRecords = registrosDoFiltroBase(records, state, reference);
  const availableClusterResult = buildClusters(
    baseFilteredRecords.filter((record) => record.followUpStatus !== "revoked"),
    privacyThreshold,
  );
  const filteredRecords = registrosDoRecorte(baseFilteredRecords, state);
  const { clusters, suppressedClusterCount } = buildClusters(
    filteredRecords.filter((record) => record.followUpStatus !== "revoked"),
    privacyThreshold,
  );
  const validos = filteredRecords.filter((record) => record.followUpStatus !== "revoked");

  return montarModeloDeCadastros(
    {
      referenceDate,
      privacyThreshold,
      porMunicipio: contagemPorMunicipio(filteredRecords, reference),
      filteredRecordCount: filteredRecords.length,
      validRecordCount: validos.length,
      recentRecordCount: validos.filter(
        (record) => ageInDays(record.createdAt, reference) <= 30,
      ).length,
      pendingRecordCount: filteredRecords.filter(
        (record) => record.followUpStatus === "pending",
      ).length,
      suppressedClusterCount,
      suppressedMunicipalityCount: 0,
      availableMunicipalities: municipiosDisponiveis(baseFilteredRecords),
      availableClusters: availableClusterResult.clusters,
      clusters,
    },
    municipalities,
    state,
  );
}
