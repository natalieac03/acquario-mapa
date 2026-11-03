/**
 * Provedores do mapa: montam os contextos de camada, eleições, cadastros,
 * locais, emendas, seleção e pedidos de aba a partir dos hooks de dado.
 *
 * - Camada sem dado gerado (histórico do TSE, trajetória) cai na padrão
 *   (eleitorado); na demonstração pública a camada de cadastros não existe.
 * - Pleito e métrica da aba da candidata moram aqui, não no painel: mapa e
 *   painel leem o mesmo par e a escolha sobrevive ao desmonte do painel. O
 *   universo é a malha inteira: ele separa "fora da disputa" de "sem denominador".
 * - A análise vem antes dos cadastros: no modo "api" os filtros dela vão na URL
 *   do resumo agregado e o servidor filtra e conta.
 * - Locais descem sob demanda, na primeira ativação; a trajetória por local já
 *   vem no bundle. Emendas vêm da API autenticada, só com a camada ativa.
 * - Ouvintes do mapa são registrados uma vez e leem o valor corrente por ref.
 */
import { useMap } from "@vis.gl/react-google-maps";
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { PUBLIC_DEMO, camadaPermitida } from "../../config/publicDemo";
import { useCampaignRegistrations } from "../../hooks/useCampaignRegistrations";
import { useCandidateLayer } from "../../hooks/useCandidateLayer";
import { useElectionHistory } from "../../hooks/useElectionHistory";
import { useDesastresLayer } from "../../hooks/useDesastresLayer";
import { useEmendasLayer } from "../../hooks/useEmendasLayer";
import { usePollingPlaces } from "../../hooks/usePollingPlaces";
import { useRegistrationAnalysis } from "../../hooks/useRegistrationAnalysis";
import { useSpectrumAnalysis } from "../../hooks/useSpectrumAnalysis";
import { useTerritorialAnalysis } from "../../hooks/useTerritorialAnalysis";
import { useTerritorialSelection } from "../../hooks/useTerritorialSelection";
import { useTerritorialWorkspace } from "../../hooks/useTerritorialWorkspace";
import type { MunicipalitySelection } from "../../types/electorate";
import type { MapLayerId } from "../../types/workspace";
import { buildAnalysisModel } from "../../utils/analysis/index.ts";
import { buildCandidateLayerModel } from "../../utils/candidateLayer";
import { buildElectionModel } from "../../utils/elections/index.ts";
import { buildPollingModel } from "../../utils/pollingPlaces/index.ts";
import {
  buildRegistrationModel,
  buildRegistrationModelFromSummary,
} from "../../utils/registrations/index.ts";
import type { parseSharedWorkspaceUrl } from "../../utils/selection";

type SharedWorkspaceState = NonNullable<ReturnType<typeof parseSharedWorkspaceUrl>>;
import { buildSpectrumModel } from "../../utils/spectrum/index.ts";
import {
  AnaliseContext,
  CadastrosContext,
  EleicaoContext,
  DesastresContext,
  EmendasContext,
  LocaisContext,
  SELECAO_INICIAL,
  SelecaoContext,
  UiContext,
  camadaEfetiva,
  estadoInicialDaUi,
  reducerDaCamada,
  reducerDaSelecao,
  reducerDaUi,
  useAnalise,
  useCadastros,
  useLocais,
  type AbaComPedido,
  type ValorSelecao,
} from "./contextos";
import { candidateData, candidateElectorateIndex, candidatePendente, electionData, electionPendente, electorateData, spectrumContests, spectrumIndex, spectrumRegistry, validMunicipalityIds } from "./dadosTerritoriais";
import { criarStoreDeHover } from "./hoverStore";
import { useMalhaMunicipal } from "./useMalhaMunicipal";
import { useBuscasNoMapa, useFocoNoMapa } from "./acoesDaSelecao.ts";


function ProvedorAnalise({
  estadoCompartilhado,
  children,
}: {
  estadoCompartilhado: unknown;
  children: ReactNode;
}) {
  const [estado, despachar] = useReducer(reducerDaCamada, {
    camada: "analysis",
    seletorAberto: false,
  });
  const trocarCamada = useCallback((camada: MapLayerId) => {
    despachar({
      tipo: "trocarCamada",
      camada: camadaEfetiva(camada, {
        permitida: (pedida) => camadaPermitida(pedida, PUBLIC_DEMO),
        eleicaoPendente: electionPendente,
        candidataPendente: candidatePendente,
      }),
    });
  }, []);
  const alternarSeletor = useCallback(() => despachar({ tipo: "alternarSeletor" }), []);
  const fecharSeletor = useCallback(() => despachar({ tipo: "fecharSeletor" }), []);

  const analysis = useTerritorialAnalysis(estadoCompartilhado);
  const spectrumAnalysis = useSpectrumAnalysis(spectrumContests);
  const municipalityValues = useMemo(() => Object.values(electorateData.municipalities), []);
  const analysisModel = useMemo(
    () =>
      buildAnalysisModel(
        municipalityValues,
        analysis.state,
        electorateData.metadata.stateElectorate,
      ),
    [analysis.state, municipalityValues],
  );
  const spectrumModel = useMemo(
    () =>
      buildSpectrumModel(spectrumContests, municipalityValues, spectrumIndex, spectrumAnalysis.state),
    [municipalityValues, spectrumAnalysis.state],
  );

  const valor = useMemo(
    () => ({
      camada: estado.camada,
      trocarCamada,
      seletorAberto: estado.seletorAberto,
      alternarSeletor,
      fecharSeletor,
      municipalityValues,
      analysis,
      analysisModel,
      spectrumAnalysis,
      spectrumModel,
    }),
    [
      alternarSeletor,
      analysis,
      analysisModel,
      estado,
      fecharSeletor,
      municipalityValues,
      spectrumAnalysis,
      spectrumModel,
      trocarCamada,
    ],
  );
  return <AnaliseContext.Provider value={valor}>{children}</AnaliseContext.Provider>;
}

function ProvedorEleicao({ children }: { children: ReactNode }) {
  const { municipalityValues } = useAnalise();
  const electionHistory = useElectionHistory(electionData);
  const candidateLayer = useCandidateLayer(candidateData, candidateElectorateIndex);
  const electionModel = useMemo(
    () => buildElectionModel(electionData, municipalityValues, electionHistory.state),
    [electionHistory.state, municipalityValues],
  );
  const candidateModel = useMemo(
    () =>
      buildCandidateLayerModel({
        dataset: candidateData,
        municipios: municipalityValues,
        electorateIndex: candidateElectorateIndex,
        state: candidateLayer.state,
      }),
    [candidateLayer.state, municipalityValues],
  );
  const valor = useMemo(
    () => ({ electionHistory, electionModel, candidateLayer, candidateModel }),
    [candidateLayer, candidateModel, electionHistory, electionModel],
  );
  return <EleicaoContext.Provider value={valor}>{children}</EleicaoContext.Provider>;
}

function ProvedorCadastros({ children }: { children: ReactNode }) {
  const { municipalityValues } = useAnalise();
  const registrationAnalysis = useRegistrationAnalysis();
  const registrations = useCampaignRegistrations(registrationAnalysis.state);
  const registrationModel = useMemo(
    () =>
      registrations.mode === "api"
        ? registrations.summary
          ? buildRegistrationModelFromSummary(
              registrations.summary,
              municipalityValues,
              registrationAnalysis.state,
            )
          : buildRegistrationModel(
              [],
              municipalityValues,
              registrationAnalysis.state,
              registrations.referenceDate,
              registrations.privacyThreshold,
            )
        : buildRegistrationModel(
            registrations.records,
            municipalityValues,
            registrationAnalysis.state,
            registrations.referenceDate,
            registrations.privacyThreshold,
          ),
    [
      municipalityValues,
      registrationAnalysis.state,
      registrations.mode,
      registrations.privacyThreshold,
      registrations.records,
      registrations.referenceDate,
      registrations.summary,
    ],
  );
  const valor = useMemo(
    () => ({ registrations, registrationAnalysis, registrationModel }),
    [registrationAnalysis, registrationModel, registrations],
  );
  return <CadastrosContext.Provider value={valor}>{children}</CadastrosContext.Provider>;
}

function ProvedorLocais({ children }: { children: ReactNode }) {
  const { camada } = useAnalise();
  const polling = usePollingPlaces(spectrumContests, camada === "polling");
  const pollingModel = useMemo(
    () =>
      buildPollingModel({
        places: polling.places,
        votes: polling.votes,
        index: spectrumIndex,
        registry: spectrumRegistry,
        contest: polling.contest,
        candidate: candidateData,
        state: polling.state,
      }),
    [polling.contest, polling.places, polling.state, polling.votes],
  );
  const valor = useMemo(() => ({ polling, pollingModel }), [polling, pollingModel]);
  return <LocaisContext.Provider value={valor}>{children}</LocaisContext.Provider>;
}

function ProvedorSelecao({
  idsCompartilhados,
  children,
}: {
  idsCompartilhados: string[] | null;
  children: ReactNode;
}) {
  const map = useMap();
  const { camada } = useAnalise();
  const { registrationAnalysis } = useCadastros();
  const { polling } = useLocais();
  const [estado, despachar] = useReducer(reducerDaSelecao, SELECAO_INICIAL);
  const [hover] = useState(() => criarStoreDeHover<MunicipalitySelection | null>(null));
  const territorialSelection = useTerritorialSelection(validMunicipalityIds, idsCompartilhados);
  const workspace = useTerritorialWorkspace(validMunicipalityIds);
  const setSelectionMapMode = territorialSelection.setMapMode;
  const featureByCodeRef = useRef(new Map<string, google.maps.Data.Feature>());
  const camadaRef = useRef<MapLayerId>("analysis");
  const pollingMunicipioRef = useRef<(id: string | null) => void>(() => {});
  useEffect(() => {
    camadaRef.current = camada;
  }, [camada]);
  useEffect(() => {
    pollingMunicipioRef.current = polling.setMunicipalityId;
  }, [polling.setMunicipalityId]);

  const { focusFeature, clearMapSelection, resetMap } = useFocoNoMapa(
    map,
    hover,
    setSelectionMapMode,
    despachar,
  );
  const { handleMunicipalitySearch, handlePlaceSearch, handlePanelSelection, aoClicarFeature } =
    useBuscasNoMapa(
      { featureByCodeRef, camadaRef, pollingMunicipioRef },
      focusFeature,
      registrationAnalysis,
      { despachar, hover, territorialSelection },
    );

  const malha = useMalhaMunicipal({
    map,
    featureByCodeRef,
    hover,
    modoRecorte: territorialSelection.mapMode,
    aoClicarFeature,
  });

  const valor = useMemo<ValorSelecao>(
    () => ({
      ...estado,
      territorialSelection,
      workspace,
      featureByCodeRef,
      hover,
      malha,
      focusFeature,
      clearMapSelection,
      resetMap,
      handleMunicipalitySearch,
      handlePlaceSearch,
      handlePanelSelection,
    }),
    [
      clearMapSelection,
      estado,
      focusFeature,
      handleMunicipalitySearch,
      handlePanelSelection,
      handlePlaceSearch,
      hover,
      malha,
      resetMap,
      territorialSelection,
      workspace,
    ],
  );
  return <SelecaoContext.Provider value={valor}>{children}</SelecaoContext.Provider>;
}

function ProvedorEmendas({ selecionado, children }: { selecionado: string | null; children: ReactNode }) {
  const { camada } = useAnalise();
  const emendas = useEmendasLayer(camada === "emendas", selecionado);
  return <EmendasContext.Provider value={emendas}>{children}</EmendasContext.Provider>;
}

function ProvedorDesastres({ selecionado, children }: { selecionado: string | null; children: ReactNode }) {
  const { camada } = useAnalise();
  const desastres = useDesastresLayer(camada === "desastres", selecionado);
  return <DesastresContext.Provider value={desastres}>{children}</DesastresContext.Provider>;
}

function ProvedorUi({ abrirSelecao, children }: { abrirSelecao: boolean; children: ReactNode }) {
  const [estado, despachar] = useReducer(reducerDaUi, abrirSelecao, estadoInicialDaUi);
  const abrirAba = useCallback((aba: AbaComPedido) => despachar({ tipo: "abrirAba", aba }), []);
  const valor = useMemo(() => ({ ...estado, abrirAba }), [abrirAba, estado]);
  return <UiContext.Provider value={valor}>{children}</UiContext.Provider>;
}

function ComSelecionado({ children }: { children: (id: string | null) => ReactNode }) {
  return <SelecaoContext.Consumer>{(valor) => children(valor?.selected?.id ?? null)}</SelecaoContext.Consumer>;
}

export function ProvedoresDoMapa({
  compartilhado,
  children,
}: {
  compartilhado: SharedWorkspaceState | null;
  children: ReactNode;
}) {
  return (
    <ProvedorAnalise estadoCompartilhado={compartilhado?.analysisState}>
      <ProvedorEleicao>
        <ProvedorCadastros>
          <ProvedorLocais>
            <ProvedorSelecao idsCompartilhados={compartilhado?.selectionIds ?? null}>
              <ComSelecionado>
                {(selecionado) => (
                  <ProvedorEmendas selecionado={selecionado}>
                    <ProvedorDesastres selecionado={selecionado}>
                      <ProvedorUi
                        abrirSelecao={Boolean(compartilhado && compartilhado.selectionIds.length > 0)}
                      >
                        {children}
                      </ProvedorUi>
                    </ProvedorDesastres>
                  </ProvedorEmendas>
                )}
              </ComSelecionado>
            </ProvedorSelecao>
          </ProvedorLocais>
        </ProvedorCadastros>
      </ProvedorEleicao>
    </ProvedorAnalise>
  );
}
