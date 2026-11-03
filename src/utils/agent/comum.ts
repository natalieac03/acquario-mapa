/**
 * Peças comuns às ferramentas do agente: blocos ideológicos, arredondamento,
 * indicadores da aba Análise e modelo do espectro.
 *
 * - Índice ideológico null não tem bloco; os percentuais dos três blocos saem
 *   arredondados.
 * - Indicadores vêm do motor da aba Análise, já formatados e com a posição no
 *   ranking do estado. Valor sem dado permanece null: nunca vira zero, nunca
 *   entra no ranking.
 * - Posições e modelo do espectro ficam em cache (WeakMap) por conjunto de
 *   municípios: `perfil_municipio` e `comparar_municipios` pedem os 20
 *   indicadores de uma vez.
 */
import type { AnalysisMetricId } from "../../types/analysis";
import type { ContextoAgente, FonteFerramenta, OrdemFerramenta } from "../../types/agent";
import type { MunicipalityProfile } from "../../types/electorate";
import type {
  PartySpectrumRegistry,
  SpectrumBlock,
  SpectrumModel,
  SpectrumSourceContest,
} from "../../types/spectrum";
import {
  ALL_ANALYSIS_BANDS,
  ANALYSIS_METRICS,
  buildAnalysisModel,
  formatAnalysisMetricValue,
  getAnalysisMetricValue,
} from "../analysis/index.ts";
import {
  buildSpectrumModel,
  classifySpectrumBlock,
  getSpectrumContestLabel,
  SPECTRUM_BLOCK_LABELS,
} from "../spectrum/index.ts";
import { direcaoDaOrdem } from "./resolvers.ts";

export function rotuloBloco(bloco: SpectrumBlock | null) {
  return bloco === null ? null : SPECTRUM_BLOCK_LABELS[bloco];
}

export function rotuloBlocoDoIndice(indice: number | null, registro: PartySpectrumRegistry) {
  return rotuloBloco(indice === null ? null : classifySpectrumBlock(indice, registro));
}

export function arredondar(valor: number | null, casas = 2) {
  if (valor === null || !Number.isFinite(valor)) return null;
  const fator = 10 ** casas;
  return Math.round(valor * fator) / fator;
}

export function percentuaisDosBlocos(blocos: { left: number; center: number; right: number }) {
  return {
    esquerdaPct: arredondar(blocos.left),
    centroPct: arredondar(blocos.center),
    direitaPct: arredondar(blocos.right),
  };
}

type PosicaoIndicador = { valor: number; posicao: number; faixa: number };

const cachePosicoes = new WeakMap<
  object,
  Map<AnalysisMetricId, Map<string, PosicaoIndicador>>
>();

function obterPosicoes(contexto: ContextoAgente, indicador: AnalysisMetricId) {
  let porIndicador = cachePosicoes.get(contexto.municipios);
  if (!porIndicador) {
    porIndicador = new Map();
    cachePosicoes.set(contexto.municipios, porIndicador);
  }
  const existente = porIndicador.get(indicador);
  if (existente) return existente;
  const modelo = buildAnalysisModel(
    contexto.municipios,
    {
      metricId: indicador,
      activeBands: [...ALL_ANALYSIS_BANDS],
      sortDirection: "desc",
    },
    contexto.eleitoradoEstadual,
  );
  const mapa = new Map(
    modelo.allItems.map((item) => [
      item.municipality.ibgeCode,
      { valor: item.value, posicao: item.rank, faixa: item.band + 1 },
    ]),
  );
  porIndicador.set(indicador, mapa);
  return mapa;
}

export function descreverIndicadores(
  contexto: ContextoAgente,
  municipio: MunicipalityProfile,
) {
  return ANALYSIS_METRICS.map((metrica) => {
    const posicoes = obterPosicoes(contexto, metrica.id);
    const posicao = posicoes.get(municipio.ibgeCode) ?? null;
    const valor = getAnalysisMetricValue(municipio, metrica.id);
    return {
      id: metrica.id,
      rotulo: metrica.label,
      unidade: metrica.unit,
      valor: arredondar(valor),
      valorFormatado: formatAnalysisMetricValue(metrica.id, valor),
      posicaoEstado: posicao?.posicao ?? null,
      municipiosComDado: posicoes.size,
      fonte: metrica.sourceLabel,
      anoReferencia: metrica.referenceYear,
    };
  });
}

const cacheEspectro = new WeakMap<object, Map<string, SpectrumModel>>();

export function obterModeloEspectro(
  contexto: ContextoAgente,
  pleito: SpectrumSourceContest,
  ordem: OrdemFerramenta = "maiores",
) {
  const chave = `${pleito.id}|${ordem}`;
  let porPleito = cacheEspectro.get(contexto.municipios);
  if (!porPleito) {
    porPleito = new Map();
    cacheEspectro.set(contexto.municipios, porPleito);
  }
  const existente = porPleito.get(chave);
  if (existente) return existente;
  const modelo = buildSpectrumModel(
    contexto.pleitos,
    contexto.municipios,
    contexto.indicePartidos,
    {
      contestId: pleito.id,
      metricId: "index",
      comparisonContestId: null,
      bandMode: "absolute",
      activeBands: [...ALL_ANALYSIS_BANDS],
      sortDirection: direcaoDaOrdem(ordem),
    },
  );
  porPleito.set(chave, modelo);
  return modelo;
}

export function fonteEspectro(
  pleito: SpectrumSourceContest,
  ondaSurvey: number,
): FonteFerramenta {
  return {
    descricao:
      "Índice ideológico do Acquário Mapa: notas de especialistas por partido ponderadas pelos votos apurados pelo TSE",
    ano: pleito.electionYear,
    pleito: getSpectrumContestLabel(pleito),
    ondaSurvey,
  };
}
