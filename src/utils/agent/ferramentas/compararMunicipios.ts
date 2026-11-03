/**
 * Ferramenta `comparar_municipios`: 2 a 3 municípios lado a lado (eleitorado e
 * posição no estado, indicadores da comparação, índice ideológico do pleito mais
 * recente). Menos de 2 reconhecidos é falha; os excedentes saem com aviso, e
 * indicador sem dado é avisado como null, nunca zero.
 */
import type { AnalysisMetricId } from "../../../types/analysis";
import type {
  ArgumentosFerramenta,
  ContextoAgente,
  RespostaFerramenta,
} from "../../../types/agent";
import type { MunicipalityProfile } from "../../../types/electorate";
import type { SpectrumModel, SpectrumSourceContest } from "../../../types/spectrum";
import { getSpectrumContestLabel } from "../../spectrum/index.ts";
import {
  arredondar,
  descreverIndicadores,
  obterModeloEspectro,
  rotuloBlocoDoIndice,
} from "../comum.ts";
import { resolverListaMunicipios, resolverPleito } from "../resolvers.ts";

const INDICADORES_COMPARACAO: AnalysisMetricId[] = [
  "electorate",
  "biometrics",
  "female",
  "populationEstimate",
  "censusPopulation",
  "populationDensity",
  "gdpPerCapita",
  "population16Plus",
  "electoralPenetration",
  "share16to24",
  "share60Plus",
  "literacyRate15Plus",
];

type Espectro = { pleito: SpectrumSourceContest; modelo: SpectrumModel } | null;

function espectroDoMunicipio(
  contexto: ContextoAgente,
  municipio: MunicipalityProfile,
  espectro: Espectro,
) {
  const item = espectro?.modelo.allItems.find(
    (candidato) => candidato.municipality.ibgeCode === municipio.ibgeCode,
  );
  if (!item || !espectro) return null;
  return {
    pleito: getSpectrumContestLabel(espectro.pleito),
    ondaSurvey: espectro.modelo.wave.year,
    indice: arredondar(item.index),
    bloco: rotuloBlocoDoIndice(item.index, contexto.registroPartidos),
    coberturaPct: arredondar(item.coveragePct),
  };
}

function compararUm(
  contexto: ContextoAgente,
  municipio: MunicipalityProfile,
  espectro: Espectro,
  avisos: string[],
) {
  const indicadores = descreverIndicadores(contexto, municipio).filter(
    (item) => INDICADORES_COMPARACAO.includes(item.id),
  );
  const semDado = indicadores.filter((indicador) => indicador.valor === null);
  if (semDado.length > 0) {
    avisos.push(
      `${municipio.name} não tem dado de: ${semDado.map((indicador) => indicador.rotulo).join(", ")} (valor null, nunca zero).`,
    );
  }
  return {
    codigoIbge: municipio.ibgeCode,
    municipio: municipio.name,
    eleitorado: municipio.electorate,
    posicaoEleitoradoEstado: municipio.stateRank,
    indicadores,
    espectro: espectroDoMunicipio(contexto, municipio, espectro),
  };
}

export async function executarCompararMunicipios(
  argumentos: ArgumentosFerramenta,
  contexto: ContextoAgente,
): Promise<RespostaFerramenta> {
  const avisos: string[] = [];
  const termos = argumentos.municipios as string[];
  const filtro = resolverListaMunicipios(contexto, termos, avisos);
  if (filtro.municipios.length < 2) {
    return {
      ok: false,
      motivo: `A comparação precisa de pelo menos 2 municípios reconhecidos; recebi: ${termos.join(", ")}.`,
    };
  }

  const pleito = resolverPleito(contexto.pleitos);
  const espectro = pleito ? { pleito, modelo: obterModeloEspectro(contexto, pleito) } : null;
  const selecionados = filtro.municipios.slice(0, 3);
  if (filtro.municipios.length > 3) {
    avisos.push("A comparação usa no máximo 3 municípios; os demais ficaram de fora.");
  }
  const dados = selecionados.map((municipio) => compararUm(contexto, municipio, espectro, avisos));

  return {
    ok: true,
    tipo: "comparar_municipios",
    total: dados.length,
    dados,
    fonte: {
      descricao: `${contexto.fonteEleitorado}; indicadores do IBGE (ano de referência por indicador)${pleito ? `; índice ideológico em ${getSpectrumContestLabel(pleito)}` : ""}`,
      ano: contexto.anoEleitorado,
      pleito: pleito ? getSpectrumContestLabel(pleito) : undefined,
      ondaSurvey: espectro?.modelo.wave.year,
    },
    avisos,
  };
}
