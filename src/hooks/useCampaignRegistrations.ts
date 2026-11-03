/**
 * Cadastros de apoiadores para o mapa, em dois modos.
 *
 * - "synthetic-demo": base sintética local mais os acréscimos do usuário, salvos
 *   no navegador só neste modo e agregados no navegador.
 * - "api": SÓ o resumo agregado do servidor (/registrations/summary, filtros base
 *   do painel na URL), relido a cada troca de filtro, com k-anonimato aplicado lá.
 *   Nenhum registro individual vem para o navegador; a listagem individual é
 *   restrita no backend e o painel não a usa. Inclusão e importação vão ao
 *   servidor e o mapa relê o agregado (o registro criado não fica aqui).
 * - Na demonstração pública o modo nunca é "api" (lá a rota responde 403).
 */
import { registrationDemoDataset } from "../data";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../auth/api";
import { parseLocalRegistrations } from "../data/parsers";
import { usePersistentState } from "./usePersistentState";
import { modoCadastros } from "../config/publicDemo";
import type {
  CampaignRegistration,
  RegistrationApiList,
  RegistrationApiSummary,
  RegistrationCreateInput,
  RegistrationDataMode,
  RegistrationState } from "../types/registrations";
import { registrationSummaryQuery, toLocalRegistration } from "../utils/registrations/index.ts";

const demoDataset = registrationDemoDataset;
const configuredMode: RegistrationDataMode = modoCadastros(import.meta.env);

function fromApi(item: RegistrationApiList["items"][number]): CampaignRegistration {
  return {
    id: item.id,
    municipalityId: item.municipality_ibge_code,
    municipalityName: item.municipality_name,
    cepPrefix: item.cep_prefix,
    neighborhood: item.neighborhood,
    latitude: item.latitude,
    longitude: item.longitude,
    geocodePrecision: item.geocode_precision,
    source: item.source,
    followUpStatus: item.follow_up_status,
    consentAt: item.consent_at,
    consentChannel: item.consent_channel,
    consentVersion: item.consent_version,
    retentionUntil: item.retention_until,
    createdAt: item.created_at,
    revokedAt: item.revoked_at,
  };
}

function toApi(input: RegistrationCreateInput) {
  return {
    external_reference: input.externalReference || null,
    municipality_ibge_code: input.municipalityId,
    cep: input.cep,
    neighborhood: input.neighborhood,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    geocode_precision: input.geocodePrecision,
    source: input.source,
    follow_up_status: input.followUpStatus,
    consent_at: input.consentAt,
    consent_channel: input.consentChannel,
    consent_version: input.consentVersion,
    retention_until: input.retentionUntil,
  };
}

function newLocalId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? `local-${crypto.randomUUID()}`
    : `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export type FiltrosDoResumo = Pick<RegistrationState, "window" | "sources" | "statuses">;

function useResumoDoServidor(query: string) {
  const [summary, setSummary] = useState<RegistrationApiSummary | null>(null);
  const [loading, setLoading] = useState(configuredMode === "api");
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    if (configuredMode !== "api") return;
    setLoading(true);
    setError(null);
    try {
      setSummary(
        await apiRequest<RegistrationApiSummary>(`/registrations/summary?${query}`),
      );
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Não foi possível carregar os cadastros.",
      );
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);
  return { summary, loading, error, setError, loadSummary };
}

type GravarLocais = (atualizar: (current: CampaignRegistration[]) => CampaignRegistration[]) => void;

function useEscritaDeCadastros(
  loadSummary: () => Promise<void>,
  setLocalRecords: GravarLocais,
  setError: (erro: string | null) => void,
) {
  const addRegistration = useCallback(async (input: RegistrationCreateInput) => {
    setError(null);
    if (configuredMode === "api") {
      const created = await apiRequest<RegistrationApiList["items"][number]>(
        "/registrations",
        { method: "POST", body: JSON.stringify(toApi(input)) },
      );
      void loadSummary();
      return fromApi(created);
    }
    const created = toLocalRegistration(input, newLocalId());
    setLocalRecords((current) => [created, ...current]);
    return created;
  }, [loadSummary, setLocalRecords, setError]);

  const importRegistrations = useCallback(
    async (inputs: RegistrationCreateInput[]) => {
      setError(null);
      if (configuredMode === "api") {
        const response = await apiRequest<{
          imported_count: number;
          items: RegistrationApiList["items"];
        }>("/registrations/import", {
          method: "POST",
          body: JSON.stringify({ items: inputs.map(toApi) }),
        });
        void loadSummary();
        return response.imported_count;
      }
      const created = inputs.map((input) =>
        toLocalRegistration(input, newLocalId()),
      );
      setLocalRecords((current) => [...created, ...current]);
      return created.length;
    },
    [loadSummary, setLocalRecords, setError],
  );
  return { addRegistration, importRegistrations };
}

export function useCampaignRegistrations(filtros: FiltrosDoResumo) {
  const [localRecords, setLocalRecords] = usePersistentState(
    "campaign-registrations:demo:v1",
    parseLocalRegistrations,
    { gravar: configuredMode === "synthetic-demo" },
  );
  const { summary, loading, error, setError, loadSummary } = useResumoDoServidor(
    registrationSummaryQuery(filtros),
  );
  const records = useMemo(
    () => (configuredMode === "api" ? [] : [...demoDataset.records, ...localRecords]),
    [localRecords],
  );
  const { addRegistration, importRegistrations } = useEscritaDeCadastros(
    loadSummary,
    setLocalRecords,
    setError,
  );
  const clearLocalAdditions = useCallback(() => setLocalRecords([]), [setLocalRecords]);

  return {
    mode: configuredMode,
    records,
    summary,
    loading,
    error,
    referenceDate:
      configuredMode === "synthetic-demo"
        ? demoDataset.metadata.referenceDate
        : (summary?.reference_date ?? new Date().toISOString().slice(0, 10)),
    privacyThreshold: summary?.privacy_threshold ?? demoDataset.metadata.privacyThreshold,
    syntheticRecordCount: demoDataset.records.length,
    localRecordCount: localRecords.length,
    addRegistration,
    importRegistrations,
    clearLocalAdditions,
    reload: loadSummary,
  };
}
