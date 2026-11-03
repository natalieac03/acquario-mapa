/**
 * Modelo da análise territorial: só municípios com valor apurado entram; cada um ganha
 * a faixa de quintil e a posição no estado (empate desempata pelo nome, pt-BR), e o
 * recorte filtra pelas faixas ativas na ordem escolhida.
 */
import type { AnalysisModel, AnalysisState } from "../../types/analysis";
import type { MunicipalityProfile } from "../../types/electorate";
import { percentage } from "../electorate.ts";
import { ALL_ANALYSIS_BANDS } from "./estado.ts";
import { calculateQuantileThresholds, getAnalysisBand, median } from "./faixas.ts";
import { getAnalysisMetric } from "./metricas.ts";
import { getAnalysisMetricValue } from "./valores.ts";

type Candidato = { municipality: MunicipalityProfile; value: number };

function classificar(candidates: Candidato[], thresholds: number[]) {
  const rankedMunicipalities = candidates.slice().sort(
    (a, b) =>
      b.value - a.value ||
      a.municipality.name.localeCompare(b.municipality.name, "pt-BR"),
  );
  const rankById = new Map(
    rankedMunicipalities.map((item, index) => [
      item.municipality.ibgeCode,
      index + 1,
    ]),
  );
  return candidates.map(({ municipality, value }) => ({
    municipality,
    value,
    band: getAnalysisBand(value, thresholds),
    rank: rankById.get(municipality.ibgeCode) ?? candidates.length,
  }));
}

function recorteDasFaixas(allItems: ReturnType<typeof classificar>, state: AnalysisState) {
  const activeBandSet = new Set(state.activeBands);
  return allItems
    .filter((item) => activeBandSet.has(item.band))
    .sort((a, b) => {
      const valueOrder =
        state.sortDirection === "desc"
          ? b.value - a.value
          : a.value - b.value;
      return (
        valueOrder ||
        a.municipality.name.localeCompare(b.municipality.name, "pt-BR")
      );
    });
}

export function buildAnalysisModel(
  municipalities: MunicipalityProfile[],
  state: AnalysisState,
  stateElectorate: number,
): AnalysisModel {
  const metric = getAnalysisMetric(state.metricId);
  const candidates = municipalities
    .map((municipality) => ({
      municipality,
      value: getAnalysisMetricValue(municipality, state.metricId),
    }))
    .filter(
      (item): item is Candidato => item.value !== null && Number.isFinite(item.value),
    );
  const values = candidates.map((item) => item.value);
  const thresholds = calculateQuantileThresholds(values);
  const allItems = classificar(candidates, thresholds);
  const filteredItems = recorteDasFaixas(allItems, state);
  const filteredValues = filteredItems.map((item) => item.value);
  const focusedElectorate = filteredItems.reduce(
    (total, item) => total + item.municipality.electorate,
    0,
  );

  return {
    metric,
    thresholds,
    bandCounts: ALL_ANALYSIS_BANDS.map(
      (band) => allItems.filter((item) => item.band === band).length,
    ),
    allItems,
    filteredItems,
    missingMunicipalityCount: municipalities.length - allItems.length,
    median: median(values),
    focusedMinimum:
      filteredValues.length > 0 ? Math.min(...filteredValues) : 0,
    focusedMaximum:
      filteredValues.length > 0 ? Math.max(...filteredValues) : 0,
    focusedElectorate,
    focusedElectoratePct: percentage(focusedElectorate, stateElectorate),
  };
}
