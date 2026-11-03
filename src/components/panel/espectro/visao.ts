/**
 * Monta a visão que cada seção do painel do espectro lê: as props, o estado das listas
 * (ranking e siglas sem nota, recolhidos de início) e as leituras derivadas do modelo.
 *
 * `metric` segue a seleção crua (state.metricId) e continua visível quando o modelo cai
 * para o índice por falta de pleito de comparação, como elections faz com o swing.
 */
import type { Dispatch, SetStateAction } from "react";
import type { AnalysisBand, AnalysisSortDirection } from "../../../types/analysis";
import type {
  PartySpectrumRegistry,
  SpectrumBandMode,
  SpectrumMetricId,
  SpectrumModel,
  SpectrumSourceContest,
  SpectrumState,
} from "../../../types/spectrum";
import { ALL_ANALYSIS_BANDS } from "../../../utils/analysis/index.ts";
import {
  getSpectrumContestLabel,
  getSpectrumMetricColors,
  SPECTRUM_METRICS,
} from "../../../utils/spectrum/index.ts";

export const INITIAL_RANKING_SIZE = 10;
export const INITIAL_UNSCORED_SIZE = 6;

export type PropsDoEspectro = {
  contests: SpectrumSourceContest[];
  registry: PartySpectrumRegistry;
  model: SpectrumModel;
  state: SpectrumState;
  onContestChange: (contestId: string) => void;
  onComparisonContestChange: (contestId: string | null) => void;
  onMetricChange: (metricId: SpectrumMetricId) => void;
  onBandModeChange: (bandMode: SpectrumBandMode) => void;
  onToggleBand: (band: AnalysisBand) => void;
  onShowAllBands: () => void;
  onSortChange: (direction: AnalysisSortDirection) => void;
  onReset: () => void;
  onSelect: (id: string) => void;
};

type Listas = {
  showAllRanking: boolean;
  setShowAllRanking: Dispatch<SetStateAction<boolean>>;
  showAllUnscored: boolean;
  setShowAllUnscored: Dispatch<SetStateAction<boolean>>;
};

export function montarVisao(props: PropsDoEspectro, listas: Listas, selectedMunicipalityId: string | null) {
  const { contests, model, state } = props;
  const comparisonContest = model.comparisonContest;
  return {
    ...props,
    ...listas,
    metric: SPECTRUM_METRICS.find((item) => item.id === state.metricId),
    allBandsActive: state.activeBands.length === ALL_ANALYSIS_BANDS.length,
    visibleRanking: listas.showAllRanking
      ? model.filteredItems
      : model.filteredItems.slice(0, INITIAL_RANKING_SIZE),
    visibleUnscored: listas.showAllUnscored
      ? model.unscoredParties
      : model.unscoredParties.slice(0, INITIAL_UNSCORED_SIZE),
    range: model.focusedMaximum - model.focusedMinimum,
    selectedItem: selectedMunicipalityId
      ? model.allItems.find(
          (item) => item.municipality.ibgeCode === selectedMunicipalityId,
        )
      : undefined,
    unscoredVotes: model.stateTotalVotes - model.stateScoredVotes,
    comparisonContest,
    comparisonOptions: contests.filter((contest) => contest.id !== model.contest.id),
    shiftRequested: state.metricId === "shift",
    shiftActive: model.metricId === "shift" && comparisonContest !== null,
    wavesDiffer:
      comparisonContest !== null &&
      model.comparisonWave !== null &&
      model.comparisonWave.year !== model.wave.year,
    officesDiffer:
      comparisonContest !== null &&
      comparisonContest.officeCode !== model.contest.officeCode,
    contestLabel: getSpectrumContestLabel(model.contest),
    comparisonLabel: comparisonContest ? getSpectrumContestLabel(comparisonContest) : "",
    metricColors: getSpectrumMetricColors(model.metricId),
  };
}

export type VisaoDoEspectro = ReturnType<typeof montarVisao>;
