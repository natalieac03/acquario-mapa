/**
 * Estilo dos polígonos do mapa: itens de cada camada indexados por código IBGE
 * (estilo e tooltip) e a parte do estilo que não depende do ponteiro (faixa,
 * destaque do recorte, seleção territorial), em callback para servir ao
 * setStyle e ao destaque de hover/seleção.
 *
 * setStyle reavalia os 246 polígonos: só reage a mudança real de camada,
 * métrica ou faixa, nunca ao ponteiro do mouse.
 */
import { useMap } from "@vis.gl/react-google-maps";
import { useCallback, useEffect, useMemo } from "react";
import {
  BASE_MUNICIPALITY_STYLE_FLAGS,
  buildMunicipalityStyle,
  type MunicipalityStyleInputs,
} from "../../utils/mapStyle";
import {
  useAnalise,
  useCadastros,
  useEleicao,
  useEmendas,
  useLocais,
  useSelecao,
} from "./contextos";
import { entradasDeEstilo } from "./estiloDaCamada.ts";
import { getFeatureCode } from "./geometria";

export function useItensDoMapa() {
  const { spectrumModel } = useAnalise();
  const { electionModel, candidateModel } = useEleicao();
  const { registrationModel } = useCadastros();
  const { pollingModel } = useLocais();
  const polling = useMemo(
    () => new Map(pollingModel.municipalityAggregates.map((item) => [item.ibgeCode, item])),
    [pollingModel.municipalityAggregates],
  );
  const candidate = useMemo(
    () => new Map((candidateModel?.allItems ?? []).map((item) => [item.ibgeCode, item])),
    [candidateModel],
  );
  const election = useMemo(
    () =>
      new Map((electionModel?.allItems ?? []).map((item) => [item.municipality.ibgeCode, item])),
    [electionModel],
  );
  const registration = useMemo(
    () => new Map(registrationModel.allItems.map((item) => [item.municipality.ibgeCode, item])),
    [registrationModel.allItems],
  );
  const spectrum = useMemo(
    () => new Map(spectrumModel.allItems.map((item) => [item.municipality.ibgeCode, item])),
    [spectrumModel.allItems],
  );
  return useMemo(
    () => ({ polling, candidate, election, registration, spectrum }),
    [candidate, election, polling, registration, spectrum],
  );
}

export type ItensDoMapa = ReturnType<typeof useItensDoMapa>;

export function useEntradasDeEstilo(itens: ItensDoMapa) {
  const map = useMap();
  const { camada: activeLayer, analysis, analysisModel, spectrumAnalysis, spectrumModel } =
    useAnalise();
  const { electionHistory, candidateModel } = useEleicao();
  const { registrationAnalysis } = useCadastros();
  const { polling, pollingModel } = useLocais();
  const emendasLayer = useEmendas();
  const { territorialSelection } = useSelecao();
  const territorialSelectionSet = useMemo(
    () => new Set(territorialSelection.ids),
    [territorialSelection.ids],
  );

  const getMunicipalityStyleInputs = useCallback(
    (featureId: string): MunicipalityStyleInputs =>
      entradasDeEstilo(
        featureId,
        {
          activeLayer,
          itens,
          analysis: {
            metricId: analysis.state.metricId,
            thresholds: analysisModel.thresholds,
            activeBands: analysis.state.activeBands,
          },
          emendas: {
            items: emendasLayer.model.items,
            paleta: emendasLayer.model.paleta,
            activeBands: emendasLayer.state.activeBands,
          },
          candidateActiveBands: candidateModel?.activeBands,
          electionActiveBands: electionHistory.state.activeBands,
          registrationActiveBands: registrationAnalysis.state.activeBands,
          spectrum: { activeBands: spectrumAnalysis.state.activeBands, metricId: spectrumModel.metricId },
          polling: { activeBands: polling.state.activeBands, metric: pollingModel.metric },
        },
        territorialSelectionSet,
      ),
    [
      analysis.state.activeBands,
      analysis.state.metricId,
      analysisModel.thresholds,
      activeLayer,
      emendasLayer.model.items,
      emendasLayer.model.paleta,
      emendasLayer.state.activeBands,
      candidateModel,
      electionHistory.state.activeBands,
      itens,
      registrationAnalysis.state.activeBands,
      spectrumAnalysis.state.activeBands,
      spectrumModel.metricId,
      polling.state.activeBands,
      pollingModel.metric,
      territorialSelectionSet,
    ],
  );

  useEstiloBase(map, getMunicipalityStyleInputs);
  return getMunicipalityStyleInputs;
}

function useEstiloBase(
  map: ReturnType<typeof useMap>,
  getMunicipalityStyleInputs: (featureId: string) => MunicipalityStyleInputs,
) {
  useEffect(() => {
    if (!map) return;
    map.data.setStyle((feature) =>
      buildMunicipalityStyle(
        getMunicipalityStyleInputs(getFeatureCode(feature)),
        BASE_MUNICIPALITY_STYLE_FLAGS,
      ),
    );
  }, [getMunicipalityStyleInputs, map]);
}
