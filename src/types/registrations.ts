/**
 * Cadastros de apoiadores: registro, base (sintética local ou resumo agregado da
 * API), estado do painel, modelo da camada e formatos da API (snake_case).
 * - metadata.state é string: a conferência de que a base é do estado configurado
 *   é de runtime, contra `ESTADO.uf`, feita por quem carrega o arquivo.
 * - GET /registrations/summary é o único formato em que cadastros do banco chegam
 *   ao navegador: nunca traz registro individual, município com 1 a 4 cadastros
 *   vem com contagens null (k-anonimato) e cluster abaixo do limiar nem aparece.
 * - suppressed: município com cadastros mas abaixo do limiar (modo "api"); fica
 *   sem faixa, como zero, e a interface diz "menos de N" em vez de "nenhum".
 * - No cluster, neighborhoodKey é a chave normalizada (sem acento, minúscula,
 *   espaços colapsados) e neighborhood a grafia mais frequente do grupo.
 */
import type { AnalysisBand, AnalysisSortDirection } from "./analysis";
import type { MunicipalityProfile } from "./electorate";

export type RegistrationSource = "field" | "event" | "digital" | "referral";
export type RegistrationFollowUpStatus =
  | "pending"
  | "contacted"
  | "completed"
  | "revoked";
export type RegistrationMetricId = "total" | "rate" | "recent";
export type RegistrationWindow = "30" | "90" | "all";
export type RegistrationDataMode = "synthetic-demo" | "api";

export type CampaignRegistration = {
  id: string;
  municipalityId: string;
  municipalityName: string;
  cepPrefix: string;
  neighborhood: string;
  latitude: number | null;
  longitude: number | null;
  geocodePrecision: "cep_centroid" | "neighborhood" | "municipality";
  source: RegistrationSource;
  followUpStatus: RegistrationFollowUpStatus;
  consentAt: string;
  consentChannel: string;
  consentVersion: string;
  retentionUntil: string;
  createdAt: string;
  revokedAt: string | null;
};

export type CampaignRegistrationDataset = {
  metadata: {
    mode: RegistrationDataMode;
  state: string;
    referenceDate: string;
    privacyThreshold: number;
    recordCount: number;
    municipalityCount: number;
    generatedAt: string;
    warning: string;
  };
  records: CampaignRegistration[];
};

export type RegistrationState = {
  metricId: RegistrationMetricId;
  window: RegistrationWindow;
  municipalityId: string | null;
  neighborhood: string | null;
  cepPrefix: string | null;
  sources: RegistrationSource[];
  statuses: RegistrationFollowUpStatus[];
  activeBands: AnalysisBand[];
  sortDirection: AnalysisSortDirection;
};

export type RegistrationMunicipalityItem = {
  municipality: MunicipalityProfile;
  total: number;
  recent: number;
  rate: number;
  pending: number;
  value: number;
  band: AnalysisBand | null;
  rank: number;
  suppressed?: boolean;
};

export type RegistrationCluster = {
  id: string;
  municipalityId: string;
  municipalityName: string;
  neighborhoodKey: string;
  neighborhood: string;
  cepPrefix: string;
  latitude: number;
  longitude: number;
  count: number;
};

export type RegistrationModel = {
  metricId: RegistrationMetricId;
  metricLabel: string;
  metricShortLabel: string;
  metricDescription: string;
  referenceDate: string;
  privacyThreshold: number;
  filteredRecordCount: number;
  validRecordCount: number;
  recentRecordCount: number;
  pendingRecordCount: number;
  coveredMunicipalityCount: number;
  suppressedClusterCount: number;
  suppressedMunicipalityCount: number;
  availableMunicipalities: Array<{
    municipalityId: string;
    municipalityName: string;
    count: number;
  }>;
  availableClusters: RegistrationCluster[];
  thresholds: number[];
  bandCounts: number[];
  allItems: RegistrationMunicipalityItem[];
  filteredItems: RegistrationMunicipalityItem[];
  clusters: RegistrationCluster[];
};

export type RegistrationCreateInput = {
  externalReference?: string;
  municipalityId: string;
  municipalityName: string;
  cep: string;
  neighborhood: string;
  latitude?: number | null;
  longitude?: number | null;
  geocodePrecision: CampaignRegistration["geocodePrecision"];
  source: RegistrationSource;
  followUpStatus: Exclude<RegistrationFollowUpStatus, "revoked">;
  consentAt: string;
  consentChannel: string;
  consentVersion: string;
  retentionUntil: string;
};

export type RegistrationApiList = {
  items: Array<{
    id: string;
    municipality_ibge_code: string;
    municipality_name: string;
    cep_prefix: string;
    neighborhood: string;
    latitude: number | null;
    longitude: number | null;
    geocode_precision: CampaignRegistration["geocodePrecision"];
    source: RegistrationSource;
    follow_up_status: RegistrationFollowUpStatus;
    consent_at: string;
    consent_channel: string;
    consent_version: string;
    retention_until: string;
    created_at: string;
    revoked_at: string | null;
  }>;
  total: number;
  offset: number;
  limit: number;
};

export type RegistrationApiSummary = {
  privacy_threshold: number;
  reference_date: string;
  window: RegistrationWindow;
  recent_days: number;
  total_active: number;
  municipality_count: number;
  suppressed_municipality_count: number;
  suppressed_cluster_count: number;
  by_status: Partial<Record<RegistrationFollowUpStatus, number | null>>;
  by_source: Partial<Record<RegistrationSource, number | null>>;
  municipalities: Array<{
    municipality_ibge_code: string;
    municipality_name: string;
    count: number | null;
    recent_count: number | null;
    pending_count: number | null;
  }>;
  clusters: Array<{
    municipality_ibge_code: string;
    municipality_name: string;
    neighborhood: string;
    cep_prefix: string;
    latitude: number;
    longitude: number;
    count: number;
    recent_count: number;
    pending_count: number;
  }>;
};
