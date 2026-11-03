/**
 * Modo "api" dos cadastros: o modelo sai do resumo agregado do servidor, sem um único
 * registro individual no navegador.
 * - O servidor já aplicou janela, fontes e status (os filtros base do painel vão na URL
 *   do /registrations/summary, montada por registrationSummaryQuery).
 * - O recorte geográfico é aplicado aqui sobre o que o servidor revelou: município pela
 *   linha dele; bairro/CEP só pelos clusters visíveis. Bairro abaixo do limiar não
 *   aparece, e não pode aparecer.
 * - Sem recorte, o total do estado vem inteiro do servidor (inclui os municípios
 *   ocultos, que somados não identificam ninguém).
 */
import type { MunicipalityProfile } from "../../types/electorate";
import type { RegistrationApiSummary, RegistrationCluster, RegistrationModel, RegistrationState } from "../../types/registrations";
import { montarModeloDeCadastros, type ContagemMunicipal } from "./modelo.ts";
import { normalizeNeighborhoodKey } from "./registros.ts";

function clusterDoResumo(
  cluster: RegistrationApiSummary["clusters"][number],
): RegistrationCluster {
  const neighborhoodKey = normalizeNeighborhoodKey(cluster.neighborhood);
  return {
    id: [cluster.municipality_ibge_code, neighborhoodKey, cluster.cep_prefix].join(":"),
    municipalityId: cluster.municipality_ibge_code,
    municipalityName: cluster.municipality_name,
    neighborhoodKey,
    neighborhood: cluster.neighborhood,
    cepPrefix: cluster.cep_prefix,
    latitude: cluster.latitude,
    longitude: cluster.longitude,
    count: cluster.count,
  };
}

type Recorte = {
  neighborhoodKey: string | null;
  availableClusters: RegistrationCluster[];
  clusters: RegistrationCluster[];
};

function recorteDosClusters(summary: RegistrationApiSummary, state: RegistrationState): Recorte {
  const neighborhoodKey = state.neighborhood
    ? normalizeNeighborhoodKey(state.neighborhood)
    : null;
  const availableClusters = summary.clusters.map(clusterDoResumo);
  const clusters = availableClusters.filter(
    (cluster) =>
      (!state.municipalityId || cluster.municipalityId === state.municipalityId) &&
      (!neighborhoodKey || cluster.neighborhoodKey === neighborhoodKey) &&
      (!state.cepPrefix || cluster.cepPrefix === state.cepPrefix),
  );
  return { neighborhoodKey, availableClusters, clusters };
}

function contagemPorMunicipio(
  summary: RegistrationApiSummary,
  state: RegistrationState,
  recorte: Recorte,
) {
  const porMunicipio = new Map<string, ContagemMunicipal>();
  if (recorte.neighborhoodKey || state.cepPrefix) {
    summary.clusters.forEach((cluster, indice) => {
      if (!recorte.clusters.includes(recorte.availableClusters[indice])) return;
      const atual = porMunicipio.get(cluster.municipality_ibge_code) ?? {
        total: 0,
        recent: 0,
        pending: 0,
        suppressed: false,
      };
      atual.total += cluster.count;
      atual.recent += cluster.recent_count;
      atual.pending += cluster.pending_count;
      porMunicipio.set(cluster.municipality_ibge_code, atual);
    });
    return porMunicipio;
  }
  for (const linha of summary.municipalities) {
    if (state.municipalityId && linha.municipality_ibge_code !== state.municipalityId) {
      continue;
    }
    porMunicipio.set(linha.municipality_ibge_code, {
      total: linha.count ?? 0,
      recent: linha.recent_count ?? 0,
      pending: linha.pending_count ?? 0,
      suppressed: linha.count === null,
    });
  }
  return porMunicipio;
}

function municipiosDisponiveis(summary: RegistrationApiSummary) {
  return summary.municipalities
    .filter((linha) => linha.count !== null)
    .map((linha) => ({
      municipalityId: linha.municipality_ibge_code,
      municipalityName: linha.municipality_name,
      count: linha.count as number,
    }))
    .sort((a, b) => a.municipalityName.localeCompare(b.municipalityName, "pt-BR"));
}

export function buildRegistrationModelFromSummary(
  summary: RegistrationApiSummary,
  municipalities: MunicipalityProfile[],
  state: RegistrationState,
): RegistrationModel {
  const recorte = recorteDosClusters(summary, state);
  const porMunicipio = contagemPorMunicipio(summary, state, recorte);
  const visiveis = [...porMunicipio.values()].filter((item) => !item.suppressed);
  const somaVisivel = (campo: "total" | "recent" | "pending") =>
    visiveis.reduce((soma, item) => soma + item[campo], 0);
  const semRecorte = !state.municipalityId && !recorte.neighborhoodKey && !state.cepPrefix;
  const total = semRecorte ? summary.total_active : somaVisivel("total");
  const pendentes = semRecorte
    ? (summary.by_status.pending ?? somaVisivel("pending"))
    : somaVisivel("pending");

  return montarModeloDeCadastros(
    {
      referenceDate: summary.reference_date,
      privacyThreshold: summary.privacy_threshold,
      porMunicipio,
      filteredRecordCount: total,
      validRecordCount: total,
      recentRecordCount: somaVisivel("recent"),
      pendingRecordCount: pendentes,
      suppressedClusterCount: summary.suppressed_cluster_count,
      suppressedMunicipalityCount: [...porMunicipio.values()].filter(
        (item) => item.suppressed,
      ).length,
      availableMunicipalities: municipiosDisponiveis(summary),
      availableClusters: recorte.availableClusters,
      clusters: recorte.clusters,
    },
    municipalities,
    state,
  );
}

export function registrationSummaryQuery(
  state: Pick<RegistrationState, "window" | "sources" | "statuses">,
): string {
  const params = new URLSearchParams({ window: state.window });
  for (const source of state.sources) params.append("sources", source);
  for (const status of state.statuses) {
    if (status !== "revoked") params.append("statuses", status);
  }
  return params.toString();
}
