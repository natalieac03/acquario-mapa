/**
 * Carregamento sob demanda da camada de locais: locais (por UF) e votos (por pleito).
 *
 * - Os JSON de src/data/polling saem como arquivo estático com hash (/assets, cache
 *   imutável) e são lidos por fetch: nunca entram no bundle, e JSON.parse custa
 *   menos que avaliar o mesmo dado como módulo JS.
 * - Sem ETL rodado nenhum arquivo casa e o carregador devolve null; erro de rede
 *   ou de validação também vira null, guardado em cache como qualquer resultado.
 * - Uma requisição por chave: pedidos simultâneos compartilham a mesma promessa.
 * - hasNeighborhoodMesh é o gancho da malha de bairros, hoje sempre falso: um
 *   src/data/neighborhoods-{ibge}.geojson passaria a ser achado pelo glob e a
 *   camada poderia pintar o polígono em vez da bolha agregada.
 */
import type {
  PollingPlacesDataset,
  PollingVotesDataset,
} from "../types/pollingPlaces";
import {
  parsePollingPlacesDataset,
  parsePollingVotesDataset,
} from "./pollingPlaces/index.ts";
import { STATE_UF } from "./state.ts";

type JsonLoader = () => Promise<unknown>;

function carregadoresPorFetch(urls: Record<string, string>): Record<string, JsonLoader> {
  return Object.fromEntries(
    Object.entries(urls).map(([caminho, url]) => [
      caminho,
      async () => {
        const resposta = await fetch(url);
        if (!resposta.ok) throw new Error(`${caminho}: HTTP ${resposta.status}`);
        return resposta.json();
      },
    ]),
  );
}

const placesModules = carregadoresPorFetch(
  import.meta.glob("../data/polling/places-*.json", {
    query: "?url",
    import: "default",
    eager: true,
  }) as Record<string, string>,
);

const votesModules = carregadoresPorFetch(
  import.meta.glob("../data/polling/votes-*.json", {
    query: "?url",
    import: "default",
    eager: true,
  }) as Record<string, string>,
);

const neighborhoodMeshModules = import.meta.glob(
  "../data/neighborhoods-*.geojson",
  { query: "?raw", import: "default" },
) as Record<string, JsonLoader>;

export function hasNeighborhoodMesh(ibgeCode: string) {
  return `../data/neighborhoods-${ibgeCode}.geojson` in neighborhoodMeshModules;
}

const placesCache = new Map<string, PollingPlacesDataset | null>();
const votesCache = new Map<string, PollingVotesDataset | null>();
const placesRequests = new Map<string, Promise<PollingPlacesDataset | null>>();
const votesRequests = new Map<string, Promise<PollingVotesDataset | null>>();

export async function loadPollingPlaces(
  state = STATE_UF,
): Promise<PollingPlacesDataset | null> {
  if (placesCache.has(state)) return placesCache.get(state) ?? null;
  const pending = placesRequests.get(state);
  if (pending) return pending;
  const loader = placesModules[`../data/polling/places-${state}.json`];
  const request = (loader ? loader() : Promise.resolve(null))
    .then((value) => {
      const dataset = parsePollingPlacesDataset(value);
      placesCache.set(state, dataset);
      return dataset;
    })
    .catch(() => {
      placesCache.set(state, null);
      return null;
    })
    .finally(() => {
      placesRequests.delete(state);
    });
  placesRequests.set(state, request);
  return request;
}

export async function loadPollingVotes(
  contestId: string,
): Promise<PollingVotesDataset | null> {
  if (!contestId) return null;
  if (votesCache.has(contestId)) return votesCache.get(contestId) ?? null;
  const pending = votesRequests.get(contestId);
  if (pending) return pending;
  const loader = votesModules[`../data/polling/votes-${contestId}.json`];
  const request = (loader ? loader() : Promise.resolve(null))
    .then((value) => {
      const dataset = parsePollingVotesDataset(value);
      votesCache.set(contestId, dataset);
      return dataset;
    })
    .catch(() => {
      votesCache.set(contestId, null);
      return null;
    })
    .finally(() => {
      votesRequests.delete(contestId);
    });
  votesRequests.set(contestId, request);
  return request;
}
