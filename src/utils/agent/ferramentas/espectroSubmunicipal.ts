/**
 * Ferramenta `espectro_submunicipal`: índice ideológico por local de votação ou
 * bairro de um município.
 *
 * - Sem locais ou votos por local do pleito, responde o motivo da ausência (camada
 *   não gerada, município sem local, pleito sem votos por local).
 * - Mesmo motor da camada submunicipal do mapa: soma os VOTOS antes de calcular o
 *   índice (média ponderada de verdade, jamais média de médias).
 * - Reporta o índice ideológico, nunca o percentual de uma sigla nem o voto
 *   nominal da candidata: sem sigla e sem pleito dela, o modelo mede o índice em
 *   QUALQUER cargo, inclusive Presidente e Governador.
 */
import type {
  ArgumentosFerramenta,
  ContextoAgente,
  FonteFerramenta,
  OrdemFerramenta,
  RespostaFerramenta,
} from "../../../types/agent";
import type { MunicipalityProfile } from "../../../types/electorate";
import type { PollingModel } from "../../../types/pollingPlaces";
import type { PartySpectrumRegistry, SpectrumSourceContest } from "../../../types/spectrum";
import { ALL_ANALYSIS_BANDS } from "../../analysis/index.ts";
import {
  buildPollingModel,
  getPollingContestId,
  isPollingPlacesDatasetPending,
} from "../../pollingPlaces/index.ts";
import { getSpectrumContestLabel } from "../../spectrum/index.ts";
import { AVISO_LOCAIS_PENDENTES, plural, truncar } from "../avisos.ts";
import {
  arredondar,
  fonteEspectro,
  percentuaisDosBlocos,
  rotuloBloco,
  rotuloBlocoDoIndice,
} from "../comum.ts";
import { obterLocais, obterVotosPorLocal } from "../locais.ts";
import {
  direcaoDaOrdem,
  motivoPleitoDoEspectro,
  resolverLimite,
  resolverMunicipioDoArgumento,
  resolverOrdem,
  resolverPleito,
} from "../resolvers.ts";

type Unidade = "bairro" | "local";

type Consulta = {
  municipio: MunicipalityProfile;
  pleito: SpectrumSourceContest;
  unidade: Unidade;
  ordem: OrdemFerramenta;
  fonte: FonteFerramenta;
  avisos: string[];
};

function semDados(consulta: Consulta, motivo: string): RespostaFerramenta {
  return {
    ok: true,
    tipo: "espectro_submunicipal",
    total: 0,
    dados: [],
    fonte: consulta.fonte,
    avisos: [...consulta.avisos, motivo],
    resumo: {
      municipio: consulta.municipio.name,
      codigoIbge: consulta.municipio.ibgeCode,
      pleito: getSpectrumContestLabel(consulta.pleito),
      unidade: consulta.unidade,
      dadosDisponiveis: false,
    },
  };
}

async function carregarDados(contexto: ContextoAgente, consulta: Consulta) {
  const { municipio, pleito } = consulta;
  const locais = await obterLocais(contexto);
  if (!locais || isPollingPlacesDatasetPending(locais)) return { motivo: AVISO_LOCAIS_PENDENTES };
  if (!locais.places.some((local) => local.ibgeCode === municipio.ibgeCode)) {
    return {
      motivo: `Nenhum local de votação cadastrado para ${municipio.name} no conjunto de locais.`,
    };
  }
  const idPleito = getPollingContestId(pleito);
  const votos = await obterVotosPorLocal(contexto, idPleito);
  if (!votos || Object.keys(votos.votes).length === 0) {
    return {
      motivo: `Os votos por local de votação de ${getSpectrumContestLabel(pleito)} ainda não foram gerados (src/data/polling/votes-${idPleito}.json). Os locais existem, mas não há votação apurada por local para calcular o índice.`,
    };
  }
  return { motivo: null, locais, votos };
}

function avisosDoModelo(modelo: PollingModel, consulta: Consulta) {
  const { avisos, unidade, municipio } = consulta;
  const semIndice = modelo.missingIndexCount;
  if (semIndice > 0) {
    const nome = unidade === "bairro" ? plural(semIndice, "bairro", "bairros") : plural(semIndice, "local", "locais");
    avisos.push(
      `${semIndice} ${nome} ${plural(semIndice, "ficou", "ficaram")} sem índice (nenhum voto em partido com nota na onda ${modelo.waveYear}): valor null, fora do ranking.`,
    );
  }
  const semCoordenada = modelo.placesWithoutCoordinateCount;
  if (semCoordenada > 0) {
    avisos.push(
      `${semCoordenada} ${plural(semCoordenada, "local", "locais")} de ${municipio.name} sem coordenada: ${plural(semCoordenada, "entra", "entram")} no índice, mas não ${plural(semCoordenada, "aparece", "aparecem")} no mapa.`,
    );
  }
  avisos.push(
    "A medida é do LOCAL onde se vota, não do endereço de quem vota; o bairro é a soma dos locais daquele bairro, não um polígono.",
  );
}

function linhaDaUnidade(
  item: PollingModel["filteredUnits"][number],
  unidade: Unidade,
  registro: PartySpectrumRegistry,
) {
  return {
    posicaoNoMunicipio: item.rank,
    unidade,
    nome: item.name,
    bairro: item.neighborhood,
    endereco: unidade === "local" ? item.address : null,
    zonaEleitoral: unidade === "local" ? item.zone : null,
    locaisAgregados: item.placeCount,
    indice: arredondar(item.index),
    bloco: rotuloBlocoDoIndice(item.index, registro),
    eleitores: item.electorate,
    secoes: item.sectionCount,
    votosTotais: item.totalVotes,
    votosComNota: item.scoredVotes,
    coberturaPct: arredondar(item.coveragePct),
    ...percentuaisDosBlocos(item.blockSharePct),
    partidoMaisVotado: item.leadingPartyCode || null,
  };
}

function resumoDoMunicipio(modelo: PollingModel, consulta: Consulta) {
  return {
    municipio: consulta.municipio.name,
    codigoIbge: consulta.municipio.ibgeCode,
    pleito: modelo.contestLabel,
    ondaSurvey: modelo.waveYear,
    unidade: consulta.unidade,
    dadosDisponiveis: true,
    indiceDoMunicipio: arredondar(modelo.summary.index),
    blocoDoMunicipio: rotuloBloco(modelo.summary.block),
    ...percentuaisDosBlocos(modelo.summary.blockSharePct),
    coberturaPct: arredondar(modelo.summary.coveragePct),
    locais: modelo.summary.placeCount,
    bairros: modelo.summary.neighborhoodCount,
    eleitorado: modelo.summary.electorate,
    ordem: consulta.ordem,
  };
}

export async function executarEspectroSubmunicipal(
  argumentos: ArgumentosFerramenta,
  contexto: ContextoAgente,
): Promise<RespostaFerramenta> {
  const avisos: string[] = [];
  const resolvido = resolverMunicipioDoArgumento(contexto, String(argumentos.municipio), avisos);
  if ("falha" in resolvido) return resolvido.falha;
  const pleito = resolverPleito(contexto.pleitos, argumentos.pleito);
  if (!pleito) return { ok: false, motivo: motivoPleitoDoEspectro(contexto, argumentos.pleito) };
  const consulta: Consulta = {
    municipio: resolvido.municipio,
    pleito,
    unidade: argumentos.unidade === "local" ? "local" : "bairro",
    ordem: resolverOrdem(argumentos.ordem),
    fonte: fonteEspectro(pleito, pleito.waveYear),
    avisos,
  };

  const dados = await carregarDados(contexto, consulta);
  if (dados.motivo !== null) return semDados(consulta, dados.motivo);

  const modelo = buildPollingModel({
    places: dados.locais.places,
    votes: dados.votos.votes,
    index: contexto.indicePartidos,
    registry: contexto.registroPartidos,
    contest: pleito,
    state: {
      contestId: pleito.id,
      viewMode: consulta.unidade === "bairro" ? "neighborhoods" : "places",
      municipalityId: consulta.municipio.ibgeCode,
      partyCode: null,
      candidateContestId: null,
      candidateRate: false,
      activeBands: [...ALL_ANALYSIS_BANDS],
      sortDirection: direcaoDaOrdem(consulta.ordem),
    },
  });
  avisosDoModelo(modelo, consulta);

  const plurais = consulta.unidade === "bairro" ? "bairros" : "locais de votação";
  const recorte = truncar(modelo.filteredUnits, resolverLimite(argumentos.limite), avisos, plurais);
  return {
    ok: true,
    tipo: "espectro_submunicipal",
    total: modelo.filteredUnits.length,
    dados: recorte.map((item) => linhaDaUnidade(item, consulta.unidade, contexto.registroPartidos)),
    fonte: consulta.fonte,
    avisos,
    resumo: resumoDoMunicipio(modelo, consulta),
  };
}
