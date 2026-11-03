/**
 * Textos do mapa por camada: leitura do município sob o ponteiro, rótulos do
 * cartão "Camada ativa" e a aba que o cartão abre.
 *
 * - Camada sem leitura própria (ou sem modelo) cai no indicador da Análise.
 * - Na medida da candidata, município sem valor é município onde ela não era
 *   candidata, não "sem dado".
 * - O cartão da candidata abre a aba dela mesmo sem modelo: a aba explica a ausência.
 */
import type { MapLayerId } from "../../types/workspace";
import { formatAnalysisMetricValue, getAnalysisMetricValue } from "../../utils/analysis/index.ts";
import { describeCandidateLayerItem, getCandidateLayerShortLabel } from "../../utils/candidateLayer";
import { DESASTRES_METRICS, formatDesastresValue } from "../../utils/desastresLayer";
import { formatElectionMetricValue } from "../../utils/elections/index.ts";
import { formatPollingValue } from "../../utils/pollingPlaces/index.ts";
import { formatRegistrationMetricValue } from "../../utils/registrations/index.ts";
import { formatSpectrumValue } from "../../utils/spectrum/index.ts";
import type {
  AbaComPedido,
  ValorAnalise,
  ValorCadastros,
  ValorDesastres,
  ValorEleicao,
  ValorEmendas,
  ValorLocais,
  ValorSelecao,
} from "./contextos";
import { opcoesDeRotuloDosLocais, rotuloDaMetricaDosLocais } from "./rotulosDosLocais";
import type { ItensDoMapa } from "./useEstiloDoMapa";

export type Contextos = {
  analise: ValorAnalise;
  eleicao: ValorEleicao;
  cadastros: ValorCadastros;
  locais: ValorLocais;
  desastres: ValorDesastres;
  emendas: ValorEmendas;
};

type Municipio = NonNullable<ValorSelecao["selected"]>;
type Hover = { id: string; name: string; metrics: Municipio["metrics"] | null | undefined };

type TextoDoTooltip = (contextos: Contextos, itens: ItensDoMapa, hovered: Hover) => string | null;

function valorDoEspectro({ analise }: Contextos, itens: ItensDoMapa, hovered: Hover) {
  const { spectrumModel } = analise;
  const item = itens.spectrum.get(hovered.id);
  if (!item || item.value === null) {
    return spectrumModel.metricId === "shift"
      ? "Sem índice em um dos pleitos"
      : "Sem índice neste pleito";
  }
  return formatSpectrumValue(spectrumModel.metricId, item.value);
}

function valorDosLocais({ locais }: Contextos, itens: ItensDoMapa, hovered: Hover) {
  const { pollingModel } = locais;
  const item = itens.polling.get(hovered.id);
  if (!item || item.value === null) {
    return pollingModel.metric === "votosCandidata"
      ? `${pollingModel.candidate?.nomeUrna ?? "A candidata"} não disputou neste município`
      : pollingModel.metric === "votoPartido"
        ? "Sem voto apurado por local neste pleito"
        : "Sem índice por local neste pleito";
  }
  return `${formatPollingValue(pollingModel.metric, item.value, { ...opcoesDeRotuloDosLocais(pollingModel), inScope: item.candidateInScope })} · ${item.placeCount} locais`;
}

const TEXTO_DO_TOOLTIP: Partial<Record<MapLayerId, TextoDoTooltip>> = {
  candidato: ({ eleicao }, itens, hovered) =>
    eleicao.candidateModel
      ? describeCandidateLayerItem(eleicao.candidateModel, itens.candidate.get(hovered.id))
      : null,
  election: ({ eleicao }, itens, hovered) =>
    eleicao.electionModel
      ? formatElectionMetricValue(
          eleicao.electionModel.metricId,
          itens.election.get(hovered.id)?.value ?? 0,
        )
      : null,
  registration: ({ cadastros }, itens, hovered) =>
    formatRegistrationMetricValue(
      cadastros.registrationAnalysis.state.metricId,
      itens.registration.get(hovered.id)?.value ?? 0,
    ),
  spectrum: valorDoEspectro,
  polling: valorDosLocais,
  desastres: ({ desastres }, _itens, hovered) =>
    formatDesastresValue(desastres.metric, desastres.model.valueFor(hovered.id)),
};

export function textoDoTooltip(camada: MapLayerId, contextos: Contextos, itens: ItensDoMapa, hovered: Hover) {
  const texto = TEXTO_DO_TOOLTIP[camada]?.(contextos, itens, hovered) ?? null;
  if (texto !== null) return texto;
  const { analysis } = contextos.analise;
  return hovered.metrics
    ? formatAnalysisMetricValue(
        analysis.state.metricId,
        getAnalysisMetricValue(hovered.metrics, analysis.state.metricId),
      )
    : "Sem dados territoriais";
}

type Cartao = { aria: string; curto: string };

const ROTULO_DO_MODO = { geral: "todos os autores", partido: "por partido", parlamentar: "por parlamentar" } as const;

const CARTAO_DA_CAMADA: Partial<Record<MapLayerId, (contextos: Contextos) => Cartao | null>> = {
  candidato: ({ eleicao: { candidateModel } }) =>
    candidateModel
      ? {
          aria: `Abrir a aba de ${candidateModel.contest.candidatura.nomeUrna} · ${candidateModel.metric.label}`,
          curto: getCandidateLayerShortLabel(candidateModel),
        }
      : null,
  election: ({ eleicao: { electionModel } }) =>
    electionModel
      ? {
          aria: `Abrir histórico da camada ${electionModel.candidate.ballotName}`,
          curto: `${electionModel.candidate.ballotName} · ${electionModel.metricShortLabel}`,
        }
      : null,
  emendas: ({ emendas: { state } }) => ({
    aria: "Abrir a aba de emendas",
    curto: `Emendas · ${ROTULO_DO_MODO[state.modo]}`,
  }),
  desastres: ({ desastres: { metric } }) => ({
    aria: "Abrir controles da camada de desastres",
    curto: `Desastres · ${DESASTRES_METRICS.find((item) => item.id === metric)?.shortLabel ?? ""}`,
  }),
  registration: ({ cadastros: { registrationModel } }) => ({
    aria: `Abrir cadastros da camada ${registrationModel.metricLabel}`,
    curto: registrationModel.metricShortLabel,
  }),
  spectrum: ({ analise: { spectrumModel } }) => ({
    aria: `Abrir espectro da camada ${spectrumModel.metricLabel}`,
    curto: `Espectro · ${spectrumModel.metricShortLabel}`,
  }),
  polling: ({ locais: { pollingModel } }) => ({
    aria: `Abrir camada de locais de votação · ${rotuloDaMetricaDosLocais(pollingModel)}`,
    curto: `Locais · ${rotuloDaMetricaDosLocais(pollingModel)}`,
  }),
};

export function cartaoDaCamada(camada: MapLayerId, contextos: Contextos): Cartao {
  const cartao = CARTAO_DA_CAMADA[camada]?.(contextos) ?? null;
  if (cartao) return cartao;
  const { analysisModel } = contextos.analise;
  return {
    aria: `Abrir análise da camada ${analysisModel.metric.label}`,
    curto: analysisModel.metric.shortLabel,
  };
}

const ABA_DA_CAMADA: Partial<Record<MapLayerId, AbaComPedido>> = {
  candidato: "candidate",
  election: "election",
  registration: "registration",
  spectrum: "spectrum",
  polling: "polling",
  desastres: "desastres",
  emendas: "emendas",
};

export function abaDaCamada(camada: MapLayerId): AbaComPedido {
  return ABA_DA_CAMADA[camada] ?? "analysis";
}
