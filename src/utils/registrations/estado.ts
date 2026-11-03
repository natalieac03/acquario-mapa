/**
 * Estado da camada de cadastros: padrão, saneamento do que volta do armazenamento e
 * alternância de faixas.
 * - Bairro e CEP só valem dentro de um município válido.
 * - Listas guardam itens válidos e sem repetição; lista vazia ou ausente volta ao
 *   padrão, porque filtro sem opção não filtraria nada.
 */
import { ALL_ANALYSIS_BANDS, toggleAnalysisBand } from "../analysis/index.ts";
import type { AnalysisBand } from "../../types/analysis";
import type { RegistrationFollowUpStatus, RegistrationMetricId, RegistrationSource, RegistrationState } from "../../types/registrations";
import { REGISTRATION_METRICS, REGISTRATION_SOURCES, REGISTRATION_STATUSES } from "./rotulos.ts";

const metricIds = new Set(REGISTRATION_METRICS.map((metric) => metric.id));

const sourceIds = new Set(REGISTRATION_SOURCES);

const statusIds = new Set(REGISTRATION_STATUSES);

export function getDefaultRegistrationState(): RegistrationState {
  return {
    metricId: "total",
    window: "all",
    municipalityId: null,
    neighborhood: null,
    cepPrefix: null,
    sources: [...REGISTRATION_SOURCES],
    statuses: ["pending", "contacted", "completed"],
    activeBands: [...ALL_ANALYSIS_BANDS],
    sortDirection: "desc",
  };
}

type Bruto = Record<string, unknown>;

function lerMetrica(candidate: Bruto, fallback: RegistrationState): RegistrationMetricId {
  return typeof candidate.metricId === "string" &&
    metricIds.has(candidate.metricId as RegistrationMetricId)
    ? (candidate.metricId as RegistrationMetricId)
    : fallback.metricId;
}

function lerJanela(candidate: Bruto, fallback: RegistrationState): RegistrationState["window"] {
  return candidate.window === "30" ||
    candidate.window === "90" ||
    candidate.window === "all"
    ? candidate.window
    : fallback.window;
}

function lerRecorteGeografico(candidate: Bruto) {
  const municipalityId =
    typeof candidate.municipalityId === "string" && /^\d{7}$/.test(candidate.municipalityId)
      ? candidate.municipalityId
      : null;
  const neighborhood =
    municipalityId && typeof candidate.neighborhood === "string" && candidate.neighborhood.trim()
      ? candidate.neighborhood.trim().replace(/\s+/g, " ").slice(0, 160)
      : null;
  const cepPrefix =
    municipalityId && typeof candidate.cepPrefix === "string" && /^\d{5}$/.test(candidate.cepPrefix.trim())
      ? candidate.cepPrefix.trim()
      : null;
  return { municipalityId, neighborhood, cepPrefix };
}

function unicosValidos<T>(valor: unknown, aceita: (item: unknown) => item is T): T[] | null {
  return Array.isArray(valor) ? Array.from(new Set(valor.filter(aceita))) : null;
}

const ehFonte = (source: unknown): source is RegistrationSource =>
  typeof source === "string" && sourceIds.has(source as RegistrationSource);

const ehStatus = (item: unknown): item is RegistrationFollowUpStatus =>
  typeof item === "string" && statusIds.has(item as RegistrationFollowUpStatus);

const ehFaixa = (band: unknown): band is AnalysisBand =>
  typeof band === "number" && Number.isInteger(band) && band >= 0 && band <= 4;

function ouPadrao<T>(lista: T[] | null, padrao: T[]): T[] {
  return lista && lista.length > 0 ? lista : padrao;
}

export function sanitizeRegistrationState(value: unknown): RegistrationState {
  const fallback = getDefaultRegistrationState();
  if (!value || typeof value !== "object") return fallback;
  const candidate = value as Bruto;
  const activeBands = unicosValidos(candidate.activeBands, ehFaixa)?.sort((a, b) => a - b) ?? null;
  return {
    metricId: lerMetrica(candidate, fallback),
    window: lerJanela(candidate, fallback),
    ...lerRecorteGeografico(candidate),
    sources: ouPadrao(unicosValidos(candidate.sources, ehFonte), fallback.sources),
    statuses: ouPadrao(unicosValidos(candidate.statuses, ehStatus), fallback.statuses),
    activeBands: ouPadrao(activeBands, fallback.activeBands),
    sortDirection: candidate.sortDirection === "asc" ? "asc" : "desc",
  };
}

export function toggleRegistrationBand(
  activeBands: AnalysisBand[],
  band: AnalysisBand,
) {
  return toggleAnalysisBand(activeBands, band);
}
