/**
 * Cor e foco de um polígono na camada ativa (sem o ponteiro, que é do destaque),
 * a partir do que o estilo lê das camadas: os mesmos valores das dependências
 * do callback.
 *
 * - Faixa só existe com valor: sem ele o município fica cinza, nunca zero.
 * - Recorte por partido tinge com a cor da legenda; sem partido, rampa neutra.
 * - Na camada da candidata o município chega classificado pelo motor: valor,
 *   faixa e o motivo da ausência (fora da disputa × sem denominador).
 * - Na camada submunicipal o polígono recebe o índice agregado dos seus locais
 *   (soma dos votos antes do índice); o detalhe fica nas bolhas.
 */
import type { AnalysisBand, AnalysisMetricId } from "../../types/analysis";
import type { PollingMetric } from "../../types/pollingPlaces";
import type { SpectrumMetricId } from "../../types/spectrum";
import type { MapLayerId } from "../../types/workspace";
import { ALL_ANALYSIS_BANDS, getAnalysisBand, getAnalysisMetricValue } from "../../utils/analysis/index.ts";
import { CANDIDATE_LAYER_COLORS } from "../../utils/candidateLayer";
import { ELECTORATE_COLORS, MISSING_DATA_COLOR } from "../../utils/electorate";
import type { MunicipalityStyleInputs } from "../../utils/mapStyle";
import { getPollingMetricColors } from "../../utils/pollingPlaces/index.ts";
import { getSpectrumMetricColors } from "../../utils/spectrum/index.ts";
import type { ValorDesastres, ValorEmendas } from "./contextos";
import { electorateData } from "./dadosTerritoriais";
import type { ItensDoMapa } from "./useEstiloDoMapa";

export type FonteDoEstilo = {
  activeLayer: MapLayerId;
  itens: ItensDoMapa;
  analysis: { metricId: AnalysisMetricId; thresholds: number[]; activeBands: readonly AnalysisBand[] };
  emendas: { items: ValorEmendas["model"]["items"]; paleta: ValorEmendas["model"]["paleta"]; activeBands: readonly AnalysisBand[] };
  desastres: { items: ValorDesastres["model"]["items"]; activeBands: readonly AnalysisBand[] };
  candidateActiveBands: readonly AnalysisBand[] | undefined;
  electionActiveBands: readonly AnalysisBand[];
  registrationActiveBands: readonly AnalysisBand[];
  spectrum: { activeBands: readonly AnalysisBand[]; metricId: SpectrumMetricId };
  polling: { activeBands: readonly AnalysisBand[]; metric: PollingMetric };
};

type Leitura = {
  value: number | null;
  band: AnalysisBand | null;
  activeBands: readonly AnalysisBand[];
  cores: readonly string[];
};

const faixaComValor = (item: { value: number | null; band: AnalysisBand } | undefined) =>
  item && item.value !== null ? item.band : null;

const LEITURA_DA_CAMADA: Partial<Record<MapLayerId, (id: string, fonte: FonteDoEstilo) => Leitura>> = {
  emendas: (id, { emendas }) => {
    const item = emendas.items.get(id);
    return {
      value: item?.value ?? null,
      band: item?.band ?? null,
      activeBands: emendas.activeBands,
      cores: emendas.paleta ?? ELECTORATE_COLORS,
    };
  },
  desastres: (id, { desastres }) => {
    const item = desastres.items.get(id);
    const valor = item?.valor ?? null;
    return {
      value: valor === null ? null : Number(valor),
      band: item?.band ?? null,
      activeBands: desastres.activeBands,
      cores: ELECTORATE_COLORS,
    };
  },
  candidato: (id, { itens, candidateActiveBands }) => {
    const item = itens.candidate.get(id);
    return {
      value: item?.value ?? null,
      band: item?.band ?? null,
      activeBands: candidateActiveBands ?? ALL_ANALYSIS_BANDS,
      cores: CANDIDATE_LAYER_COLORS,
    };
  },
  election: (id, { itens, electionActiveBands }) => {
    const item = itens.election.get(id);
    return { value: item?.value ?? null, band: item?.band ?? null, activeBands: electionActiveBands, cores: ELECTORATE_COLORS };
  },
  registration: (id, { itens, registrationActiveBands }) => {
    const item = itens.registration.get(id);
    return { value: item?.value ?? null, band: item?.band ?? null, activeBands: registrationActiveBands, cores: ELECTORATE_COLORS };
  },
  spectrum: (id, { itens, spectrum }) => {
    const item = itens.spectrum.get(id);
    return {
      value: item?.value ?? null,
      band: faixaComValor(item),
      activeBands: spectrum.activeBands,
      cores: getSpectrumMetricColors(spectrum.metricId),
    };
  },
  polling: (id, { itens, polling }) => {
    const item = itens.polling.get(id);
    return {
      value: item?.value ?? null,
      band: faixaComValor(item),
      activeBands: polling.activeBands,
      cores: getPollingMetricColors(polling.metric),
    };
  },
};

function leituraDaAnalise(id: string, { analysis }: FonteDoEstilo): Leitura {
  const metrics = electorateData.municipalities[id];
  const value = metrics ? getAnalysisMetricValue(metrics, analysis.metricId) : null;
  return {
    value,
    band: value === null ? null : getAnalysisBand(value, analysis.thresholds),
    activeBands: analysis.activeBands,
    cores: ELECTORATE_COLORS,
  };
}

export function entradasDeEstilo(
  featureId: string,
  fonte: FonteDoEstilo,
  territorialSelectionSet: ReadonlySet<string>,
): MunicipalityStyleInputs {
  const leitura = (LEITURA_DA_CAMADA[fonte.activeLayer] ?? leituraDaAnalise)(featureId, fonte);
  const { band } = leitura;
  return {
    dataColor: band === null ? MISSING_DATA_COLOR : leitura.cores[band],
    isFocused: band !== null && leitura.activeBands.includes(band),
    isInTerritorialSelection: territorialSelectionSet.has(featureId),
  };
}
