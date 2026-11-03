/**
 * Locais de votação e votos por local para o agente, carregados sob demanda.
 *
 * Sem carregador injetado pelo contexto, usa o import preguiçoso. Fora do navegador
 * ou com o ETL ainda não rodado o resultado é `null` e a ferramenta responde com
 * AVISO, nunca erro. Também conta os locais de um município para o perfil.
 */
import type { ContextoAgente } from "../../types/agent";
import type { MunicipalityProfile } from "../../types/electorate";
import { isPollingPlacesDatasetPending } from "../pollingPlaces/index.ts";
import { normalizeNeighborhoodKey } from "../registrations/index.ts";
import { STATE_UF } from "../state.ts";
import { AVISO_LOCAIS_PENDENTES } from "./avisos.ts";

export async function obterLocais(contexto: ContextoAgente) {
  try {
    if (contexto.carregarLocais) return await contexto.carregarLocais(STATE_UF);
    const modulo = await import("../pollingData.ts");
    return await modulo.loadPollingPlaces(STATE_UF);
  } catch {
    return null;
  }
}

export async function obterVotosPorLocal(contexto: ContextoAgente, idPleito: string) {
  try {
    if (contexto.carregarVotosPorLocal) {
      return await contexto.carregarVotosPorLocal(idPleito);
    }
    const modulo = await import("../pollingData.ts");
    return await modulo.loadPollingVotes(idPleito);
  } catch {
    return null;
  }
}

export async function resumirLocaisDoMunicipio(
  contexto: ContextoAgente,
  municipio: MunicipalityProfile,
  avisos: string[],
) {
  const dados = await obterLocais(contexto);
  if (!dados || isPollingPlacesDatasetPending(dados)) {
    avisos.push(
      `Número de locais de votação indisponível. ${AVISO_LOCAIS_PENDENTES}`,
    );
    return null;
  }
  const locais = dados.places.filter(
    (local) => local.ibgeCode === municipio.ibgeCode,
  );
  const bairros = new Set(
    locais.map((local) => local.neighborhoodKey || normalizeNeighborhoodKey(local.neighborhood)),
  );
  return {
    total: locais.length,
    comCoordenada: locais.filter(
      (local) => local.latitude !== null && local.longitude !== null,
    ).length,
    secoes: locais.reduce((soma, local) => soma + local.sectionCount, 0),
    eleitoradoNosLocais: locais.reduce((soma, local) => soma + local.electorate, 0),
    bairros: bairros.size,
  };
}
