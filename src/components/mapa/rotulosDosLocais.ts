/**
 * Textos das bolhas de locais: opções da medida ativa (nome de urna e escala
 * do voto) e o rótulo curto usado no title, aria-label e tooltip.
 */
import type { PollingModel } from "../../types/pollingPlaces";
import { getPollingMetricShortLabel } from "../../utils/pollingPlaces/index.ts";

export function opcoesDeRotuloDosLocais(pollingModel: PollingModel) {
  return {
    rate: pollingModel.candidateRate,
    nome: pollingModel.candidate?.nomeUrna,
  };
}

export function rotuloDaMetricaDosLocais(pollingModel: PollingModel) {
  return getPollingMetricShortLabel(
    pollingModel.metric,
    pollingModel.partyCode,
    opcoesDeRotuloDosLocais(pollingModel),
  );
}
