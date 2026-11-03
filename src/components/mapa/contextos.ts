/**
 * Contextos do mapa: cada fatia de estado (camada, eleições, cadastros/locais/
 * emendas, seleção e malha, pedidos de aba) mora num contexto, e quem precisa
 * lê só a sua.
 *
 * - Estado de interface vive em reducers puros, exportados para teste;
 *   preferências do usuário (métrica, faixas, pleito...) ficam nos hooks
 *   persistidos de src/hooks. Histórico, favoritos e comparação são por usuário.
 * - A camada que de fato abre: sem dado gerado (histórico do TSE, trajetória)
 *   ou fora do permitido (cadastros na vitrine pública), cai na padrão.
 * - Pedidos de abertura de aba são contadores por aba: o painel reage à
 *   mudança do número, então dois pedidos seguidos à mesma aba também abrem.
 */
import { createContext, useContext, type MutableRefObject } from "react";
import type { useCampaignRegistrations } from "../../hooks/useCampaignRegistrations";
import type { useCandidateLayer } from "../../hooks/useCandidateLayer";
import type { useElectionHistory } from "../../hooks/useElectionHistory";
import type { useDesastresLayer } from "../../hooks/useDesastresLayer";
import type { useEmendasLayer } from "../../hooks/useEmendasLayer";
import type { usePollingPlaces } from "../../hooks/usePollingPlaces";
import type { useRegistrationAnalysis } from "../../hooks/useRegistrationAnalysis";
import type { useSpectrumAnalysis } from "../../hooks/useSpectrumAnalysis";
import type { useTerritorialAnalysis } from "../../hooks/useTerritorialAnalysis";
import type { useTerritorialSelection } from "../../hooks/useTerritorialSelection";
import type { useTerritorialWorkspace } from "../../hooks/useTerritorialWorkspace";
import type { MunicipalityProfile, MunicipalitySelection } from "../../types/electorate";
import type {
  MunicipalitySearchOption,
  PlaceSearchResolution,
  PlaceSearchTarget,
  SearchMarker,
  SelectedTerritorialLocation,
} from "../../types/search";
import type { MapLayerId, MunicipalitySelectionEvent, SelectionSource } from "../../types/workspace";
import type { buildAnalysisModel } from "../../utils/analysis/index.ts";
import type { buildCandidateLayerModel } from "../../utils/candidateLayer";
import type { buildElectionModel } from "../../utils/elections/index.ts";
import type { MapExportShape } from "../../utils/mapExport/index.ts";
import type { buildPollingModel } from "../../utils/pollingPlaces/index.ts";
import type { buildRegistrationModel } from "../../utils/registrations/index.ts";
import type { buildSpectrumModel } from "../../utils/spectrum/index.ts";
import type { StoreDeHover } from "./hoverStore";

function useContextoDoMapa<T>(contexto: React.Context<T | null>, nome: string): T {
  const valor = useContext(contexto);
  if (!valor) throw new Error(`${nome} usado fora do provedor do mapa.`);
  return valor;
}


export type EstadoDaCamada = { camada: MapLayerId; seletorAberto: boolean };
export type AcaoDaCamada =
  | { tipo: "trocarCamada"; camada: MapLayerId }
  | { tipo: "alternarSeletor" }
  | { tipo: "fecharSeletor" };

export function reducerDaCamada(estado: EstadoDaCamada, acao: AcaoDaCamada): EstadoDaCamada {
  switch (acao.tipo) {
    case "trocarCamada":
      return estado.camada === acao.camada ? estado : { ...estado, camada: acao.camada };
    case "alternarSeletor":
      return { ...estado, seletorAberto: !estado.seletorAberto };
    case "fecharSeletor":
      return estado.seletorAberto ? { ...estado, seletorAberto: false } : estado;
  }
}

export function camadaEfetiva(
  pedida: MapLayerId,
  regras: { permitida: (camada: MapLayerId) => boolean; eleicaoPendente: boolean; candidataPendente: boolean },
): MapLayerId {
  if (!regras.permitida(pedida)) return "analysis";
  if (pedida === "election" && regras.eleicaoPendente) return "analysis";
  if (pedida === "candidato" && regras.candidataPendente) return "analysis";
  return pedida;
}

export type ValorAnalise = {
  camada: MapLayerId;
  trocarCamada: (camada: MapLayerId) => void;
  seletorAberto: boolean;
  alternarSeletor: () => void;
  fecharSeletor: () => void;
  municipalityValues: MunicipalityProfile[];
  analysis: ReturnType<typeof useTerritorialAnalysis>;
  analysisModel: ReturnType<typeof buildAnalysisModel>;
  spectrumAnalysis: ReturnType<typeof useSpectrumAnalysis>;
  spectrumModel: ReturnType<typeof buildSpectrumModel>;
};
export const AnaliseContext = createContext<ValorAnalise | null>(null);
export const useAnalise = () => useContextoDoMapa(AnaliseContext, "useAnalise");


export type ValorEleicao = {
  electionHistory: ReturnType<typeof useElectionHistory>;
  electionModel: ReturnType<typeof buildElectionModel>;
  candidateLayer: ReturnType<typeof useCandidateLayer>;
  candidateModel: ReturnType<typeof buildCandidateLayerModel>;
};
export const EleicaoContext = createContext<ValorEleicao | null>(null);
export const useEleicao = () => useContextoDoMapa(EleicaoContext, "useEleicao");


export type ValorCadastros = {
  registrations: ReturnType<typeof useCampaignRegistrations>;
  registrationAnalysis: ReturnType<typeof useRegistrationAnalysis>;
  registrationModel: ReturnType<typeof buildRegistrationModel>;
};
export const CadastrosContext = createContext<ValorCadastros | null>(null);
export const useCadastros = () => useContextoDoMapa(CadastrosContext, "useCadastros");

export type ValorLocais = {
  polling: ReturnType<typeof usePollingPlaces>;
  pollingModel: ReturnType<typeof buildPollingModel>;
};
export const LocaisContext = createContext<ValorLocais | null>(null);
export const useLocais = () => useContextoDoMapa(LocaisContext, "useLocais");

export type ValorEmendas = ReturnType<typeof useEmendasLayer>;
export const EmendasContext = createContext<ValorEmendas | null>(null);
export const useEmendas = () => useContextoDoMapa(EmendasContext, "useEmendas");

export type ValorDesastres = ReturnType<typeof useDesastresLayer>;
export const DesastresContext = createContext<ValorDesastres | null>(null);
export const useDesastres = () => useContextoDoMapa(DesastresContext, "useDesastres");


export type EstadoDaSelecao = {
  selected: MunicipalitySelection | null;
  selectionEvent: MunicipalitySelectionEvent | null;
  searchMarker: SearchMarker | null;
  territorialLocation: SelectedTerritorialLocation | null;
  searchResetKey: number;
  sequencia: number;
};

export type AcaoDaSelecao =
  | { tipo: "selecionar"; municipio: MunicipalitySelection; fonte: SelectionSource; em: number }
  | { tipo: "limpar" }
  | { tipo: "marcarBusca"; marcador: SearchMarker | null; local: SelectedTerritorialLocation | null }
  | { tipo: "reiniciarBusca" };

export const SELECAO_INICIAL: EstadoDaSelecao = {
  selected: null,
  selectionEvent: null,
  searchMarker: null,
  territorialLocation: null,
  searchResetKey: 0,
  sequencia: 0,
};

export function reducerDaSelecao(estado: EstadoDaSelecao, acao: AcaoDaSelecao): EstadoDaSelecao {
  switch (acao.tipo) {
    case "selecionar": {
      const sequencia = estado.sequencia + 1;
      return {
        ...estado,
        sequencia,
        selected: acao.municipio,
        selectionEvent: {
          id: acao.municipio.id,
          source: acao.fonte,
          visitedAt: acao.em,
          sequence: sequencia,
        },
      };
    }
    case "limpar":
      return {
        ...estado,
        selected: null,
        selectionEvent: null,
        searchMarker: null,
        territorialLocation: null,
      };
    case "marcarBusca":
      return { ...estado, searchMarker: acao.marcador, territorialLocation: acao.local };
    case "reiniciarBusca":
      return { ...estado, searchResetKey: estado.searchResetKey + 1 };
  }
}

export type ValorSelecao = EstadoDaSelecao & {
  territorialSelection: ReturnType<typeof useTerritorialSelection>;
  workspace: ReturnType<typeof useTerritorialWorkspace>;
  featureByCodeRef: MutableRefObject<Map<string, google.maps.Data.Feature>>;
  hover: StoreDeHover<MunicipalitySelection | null>;
  malha: { loading: boolean; error: string | null; mapShapes: MapExportShape[] | null };
  focusFeature: (
    feature: google.maps.Data.Feature,
    source: SelectionSource,
    position?: google.maps.LatLngLiteral,
    viewport?: google.maps.LatLngBounds | null,
  ) => void;
  clearMapSelection: () => void;
  resetMap: () => void;
  handleMunicipalitySearch: (municipality: MunicipalitySearchOption, source: "municipality" | "cep") => void;
  handlePlaceSearch: (target: PlaceSearchTarget) => PlaceSearchResolution;
  handlePanelSelection: (
    id: string,
    source?: "workspace" | "analysis" | "election" | "registration" | "spectrum" | "polling" | "selection",
  ) => void;
};
export const SelecaoContext = createContext<ValorSelecao | null>(null);
export const useSelecao = () => useContextoDoMapa(SelecaoContext, "useSelecao");


export type AbaComPedido =
  | "analysis"
  | "election"
  | "registration"
  | "spectrum"
  | "polling"
  | "candidate"
  | "desastres"
  | "emendas"
  | "selection";

export type EstadoDaUi = { pedidos: Record<AbaComPedido, number> };
export type AcaoDaUi = { tipo: "abrirAba"; aba: AbaComPedido };

export function estadoInicialDaUi(abrirSelecao: boolean): EstadoDaUi {
  return {
    pedidos: {
      analysis: 0,
      election: 0,
      registration: 0,
      spectrum: 0,
      polling: 0,
      candidate: 0,
      desastres: 0,
      emendas: 0,
      selection: abrirSelecao ? 1 : 0,
    },
  };
}

export function reducerDaUi(estado: EstadoDaUi, acao: AcaoDaUi): EstadoDaUi {
  return { pedidos: { ...estado.pedidos, [acao.aba]: estado.pedidos[acao.aba] + 1 } };
}

export type ValorUi = EstadoDaUi & { abrirAba: (aba: AbaComPedido) => void };
export const UiContext = createContext<ValorUi | null>(null);
export const useUi = () => useContextoDoMapa(UiContext, "useUi");
