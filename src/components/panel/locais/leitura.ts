/**
 * O que as partes do painel de locais derivam do modelo e do estado de carga.
 *
 * Três medidas: o índice ideológico é a padrão; escolher uma sigla é escolher a segunda
 * (percentual dela); a terceira são os votos nominais da candidata, com lista de pleitos
 * própria.
 */
import type { PollingDataStatus, PollingModel, PollingState } from "../../../types/pollingPlaces";
import { ALL_ANALYSIS_BANDS } from "../../../utils/analysis/index.ts";
import { getPollingMetricColors, getPollingMetricShortLabel } from "../../../utils/pollingPlaces/index.ts";
import { STATE_LABEL } from "../../../utils/state";

export const INITIAL_RANKING_SIZE = 10;

export const PENDING_DATA_MESSAGE =
  "Dados por local de votação ainda não gerados — rode scripts/process_tse_sections.py";

export function lerCamada(
  model: PollingModel,
  state: PollingState,
  status: { placesStatus: PollingDataStatus; votesStatus: PollingDataStatus },
) {
  const { placesStatus, votesStatus } = status;
  const candidateName = model.candidate?.nomeUrna ?? "";
  const labelOptions = { rate: model.candidateRate, nome: candidateName || undefined };
  return {
    loading: placesStatus === "loading" || votesStatus === "loading",
    placesMissing: placesStatus === "missing" || placesStatus === "error",
    votesMissing: placesStatus === "ready" && (votesStatus === "missing" || votesStatus === "error"),
    dataReady: placesStatus === "ready" && votesStatus === "ready",
    allBandsActive: state.activeBands.length === ALL_ANALYSIS_BANDS.length,
    scopeName: model.municipalityName ?? STATE_LABEL,
    isPartyShare: model.metric === "votoPartido",
    isCandidate: model.metric === "votosCandidata",
    candidateName,
    labelOptions,
    metricShortLabel: getPollingMetricShortLabel(model.metric, model.partyCode, labelOptions),
    bandColors: getPollingMetricColors(model.metric),
  };
}

export type LeituraDaCamada = ReturnType<typeof lerCamada>;

export function nomeDasUnidades(model: PollingModel) {
  return model.viewMode === "neighborhoods" ? "bairros" : "locais";
}
