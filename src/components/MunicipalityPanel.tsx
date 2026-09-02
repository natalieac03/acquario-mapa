import { CAMPANHA, FLEXAO } from "../config/campanha.ts";
import {
  BadgeDollarSign,
  BarChart3,
  Briefcase,
  Check,
  Compass,
  GitCompareArrows,
  LayoutDashboard,
  ListPlus,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  PanelRightOpen,
  ScanLine,
  Scale,
  School,
  Share2,
  TrendingUp,
  UsersRound,
  Vote,
  X,
  Landmark,
  CloudLightning,
} from "lucide-react";
// `KeyboardEvent` do React sai com alias: o nome sem alias sombreia o tipo
// global do DOM, que o handler de Escape do modo expandido usa.
import {
  type KeyboardEvent as EventoDeTeclado,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTerritorialWorkspace } from "../hooks/useTerritorialWorkspace";
import { assinarAbrirAba } from "../utils/uiBus";
import { useGrupoDoPainel } from "../hooks/useGrupoDoPainel";
import {
  ABAS_POR_GRUPO,
  type GrupoDoPainel,
  grupoDaAba,
} from "../utils/painelGrupos";
import { formatAnalysisMetricValue } from "../utils/analysis";
import { REGISTRATION_METRICS } from "../utils/registrations";
import { SPECTRUM_METRICS } from "../utils/spectrum";
import type {
  MunicipalitySelection,
  TerritorialDataset,
} from "../types/electorate";
import { EmendasTab } from "./EmendasTab";
import { OpportunitiesTab } from "./OpportunitiesTab";
import type { OpportunitiesLayerController } from "../hooks/useOpportunitiesLayer";
import {
  CORES_OPORTUNIDADES,
} from "../config/coresOportunidades";
import { TIPOS as TIPOS_OPORTUNIDADE } from "../utils/opportunityTypes";
import {
  type ContextoDoMunicipio,
  MunicipalityContextBar,
} from "./panel/MunicipalityContextBar";
import type { EmendasLayerController } from "../hooks/useEmendasLayer";
import type { DesastresLayerController } from "../hooks/useDesastresLayer";
import { DesastresWindow } from "./desastres/DesastresWindow";
import { formatDesastresValue } from "../utils/desastresLayer";
import type {
  MapLayerId,
  MunicipalitySelectionEvent,
  SelectionSource,
  SidebarTab,
} from "../types/workspace";
import type { SelectedTerritorialLocation } from "../types/search";
import type {
  CandidateLayerModel,
  CandidateLayerState,
  CandidateRankingMetricId,
} from "../types/candidate";
import type {
  AnalysisBand,
  AnalysisMetricId,
  AnalysisModel,
  AnalysisSortDirection,
  AnalysisState,
} from "../types/analysis";
import type {
  ElectionDataset,
  ElectionMetricId,
  ElectionModel,
  ElectionState,
} from "../types/elections";
import type {
  RegistrationCreateInput,
  RegistrationDataMode,
  RegistrationFollowUpStatus,
  RegistrationMetricId,
  RegistrationModel,
  RegistrationSource,
  RegistrationState,
  RegistrationWindow,
} from "../types/registrations";
import type {
  PollingDataStatus,
  PollingModel,
  PollingPlacesMetadata,
  PollingState,
  PollingViewMode,
} from "../types/pollingPlaces";
import type {
  PartySpectrumRegistry,
  SpectrumBandMode,
  SpectrumMetricId,
  SpectrumModel,
  SpectrumSourceContest,
  SpectrumState,
} from "../types/spectrum";
import { percentage } from "../utils/electorate";
import { MAX_COMPARISON_ITEMS } from "../utils/workspace";
import { MAX_TERRITORIAL_SELECTION } from "../utils/selection";
import { AnalysisPanel } from "./panel/AnalysisPanel";
import { ComparisonPanel } from "./panel/ComparisonPanel";
import { HistoryPanel } from "./panel/HistoryPanel";
import { OverviewPanel } from "./panel/OverviewPanel";
import { SelectionPanel } from "./panel/SelectionPanel";
import { ElectionHistoryPanel } from "./panel/ElectionHistoryPanel";
import { CampaignRegistrationsPanel } from "./panel/CampaignRegistrationsPanel";
import { CandidatePanel } from "./panel/CandidatePanel";
import { PaidMediaPanel } from "./panel/PaidMediaPanel";
import { SocialMediaPanel } from "./panel/SocialMediaPanel";
import { SpectrumPanel } from "./panel/SpectrumPanel";
import { PollingPlacesPanel } from "./panel/PollingPlacesPanel";
import type { MapExportShape } from "../utils/mapExport";

type MunicipalityPanelProps = {
  dataset: TerritorialDataset;
  selected: MunicipalitySelection | null;
  selectionEvent: MunicipalitySelectionEvent | null;
  analysisState: AnalysisState;
  analysisModel: AnalysisModel;
  analysisOpenRequest: number;
  electionDataset: ElectionDataset;
  electionState: ElectionState;
  /** null enquanto o histórico do TSE for placeholder ("pendente"). */
  electionModel: ElectionModel | null;
  electionOpenRequest: number;
  registrationState: RegistrationState;
  registrationModel: RegistrationModel;
  registrationMode: RegistrationDataMode;
  registrationLoading: boolean;
  registrationError: string | null;
  registrationLocalRecordCount: number;
  registrationOpenRequest: number;
  spectrumContests: SpectrumSourceContest[];
  spectrumRegistry: PartySpectrumRegistry;
  spectrumState: SpectrumState;
  spectrumModel: SpectrumModel;
  spectrumOpenRequest: number;
  pollingState: PollingState;
  pollingModel: PollingModel;
  pollingPlacesStatus: PollingDataStatus;
  pollingVotesStatus: PollingDataStatus;
  pollingPlacesMetadata: PollingPlacesMetadata | null;
  pollingOpenRequest: number;
  /** pleito e métrica da aba dela: o mesmo par que pinta a camada do mapa */
  candidateState: CandidateLayerState;
  /** null quando a trajetória ainda é placeholder: a camada não é oferecida */
  candidateModel: CandidateLayerModel | null;
  candidateOpenRequest: number;
  /** geometrias do map.data para o export em PNG; null enquanto o mapa não carregou */
  mapShapes: MapExportShape[] | null;
  selectionIds: string[];
  territorialLocation: SelectedTerritorialLocation | null;
  selectionMapMode: boolean;
  selectionOpenRequest: number;
  onAnalysisMetricChange: (metricId: AnalysisMetricId) => void;
  onAnalysisBandToggle: (band: AnalysisBand) => void;
  onAnalysisShowAllBands: () => void;
  onAnalysisSortChange: (direction: AnalysisSortDirection) => void;
  onAnalysisReset: () => void;
  onElectionContestChange: (contestId: string) => void;
  onElectionCandidateChange: (candidateId: string) => void;
  onElectionMetricChange: (metricId: ElectionMetricId) => void;
  onElectionComparisonContestChange: (contestId: string) => void;
  onElectionComparisonCandidateChange: (candidateId: string) => void;
  onElectionBandToggle: (band: AnalysisBand) => void;
  onElectionShowAllBands: () => void;
  onElectionSortChange: (direction: AnalysisSortDirection) => void;
  onElectionReset: () => void;
  onRegistrationMetricChange: (metricId: RegistrationMetricId) => void;
  onRegistrationWindowChange: (window: RegistrationWindow) => void;
  onRegistrationGeographyChange: (
    municipalityId: string | null,
    neighborhood?: string | null,
    cepPrefix?: string | null,
  ) => void;
  onRegistrationSourceToggle: (source: RegistrationSource) => void;
  onRegistrationStatusToggle: (status: RegistrationFollowUpStatus) => void;
  onRegistrationBandToggle: (band: AnalysisBand) => void;
  onRegistrationShowAllBands: () => void;
  onRegistrationSortChange: (direction: AnalysisSortDirection) => void;
  onRegistrationReset: () => void;
  onRegistrationAdd: (input: RegistrationCreateInput) => Promise<unknown>;
  onRegistrationImport: (inputs: RegistrationCreateInput[]) => Promise<number>;
  onRegistrationClearLocal: () => void;
  onRegistrationReload: () => void;
  onSpectrumContestChange: (contestId: string) => void;
  onSpectrumComparisonContestChange: (contestId: string | null) => void;
  onSpectrumMetricChange: (metricId: SpectrumMetricId) => void;
  onSpectrumBandModeChange: (bandMode: SpectrumBandMode) => void;
  onSpectrumBandToggle: (band: AnalysisBand) => void;
  onSpectrumShowAllBands: () => void;
  onSpectrumSortChange: (direction: AnalysisSortDirection) => void;
  onSpectrumReset: () => void;
  onPollingContestChange: (contestId: string) => void;
  onPollingViewModeChange: (viewMode: PollingViewMode) => void;
  onPollingPartyChange: (partyCode: string) => void;
  onPollingCandidateContestChange: (contestId: string | null) => void;
  onPollingCandidateRateChange: (rate: boolean) => void;
  onPollingMunicipalityChange: (municipalityId: string | null) => void;
  onPollingBandToggle: (band: AnalysisBand) => void;
  onPollingShowAllBands: () => void;
  onPollingSortChange: (direction: AnalysisSortDirection) => void;
  onPollingReset: () => void;
  onCandidateContestChange: (contestId: string) => void;
  onCandidateMetricChange: (metricId: CandidateRankingMetricId) => void;
  onMapLayerChange: (layer: MapLayerId) => void;
  emendasController: EmendasLayerController;
  desastresController: DesastresLayerController;
  oportunidadesController: OpportunitiesLayerController;
  onSelectionSetMapMode: (active: boolean) => void;
  onSelectionToggleId: (id: string) => void;
  onSelectionAddIds: (ids: string[]) => void;
  onSelectionRemoveId: (id: string) => void;
  onSelectionClear: () => void;
  /** Volta o painel para o estado inteiro (deseleciona no mapa). */
  onClearMunicipality: () => void;
  onReset: () => void;
  onSelectMunicipality: (
    id: string,
    source?:
      | "workspace"
      | "analysis"
      | "election"
      | "registration"
      | "spectrum"
      | "polling"
      | "selection",
  ) => void;
};

type SidebarTabDefinition = {
  id: SidebarTab;
  label: string;
  icon: typeof LayoutDashboard;
};

/*
  Definição de CADA aba: rótulo e ícone. A ORDEM e o pertencimento a grupo não
  moram aqui — moram em `utils/painelGrupos.ts`, que é módulo puro e por isso
  testável. Aqui fica só o que é interface.

  `overview` e `history` continuam na lista por terem rótulo e ícone, mas não
  entram em grupo nenhum: Resumo é o cartão do município clicado (contexto,
  não seção) e fica sempre visível acima dos dois grupos; Histórico nunca teve
  botão no painel e segue entrando pela gaveta de áreas.
*/
const DEFINICOES_DE_ABA: SidebarTabDefinition[] = [
  { id: "overview", label: "Resumo", icon: LayoutDashboard },
  { id: "analysis", label: "Análise", icon: BarChart3 },
  { id: "elections", label: "Eleições", icon: Vote },
  { id: "emendas", label: "Emendas", icon: Landmark },
  { id: "desastres", label: "Desastres", icon: CloudLightning },
  { id: "spectrum", label: "Espectro", icon: Scale },
  { id: "polling", label: "Locais", icon: School },
  // O rótulo é o PAPEL, flexionado pelo gênero do conf — não o sobrenome. Um
  // sobrenome só diz quem é para quem já sabe, e obrigava cada instalação a
  // acertar o rótulo à mão para a aba fazer sentido.
  { id: "candidate", label: CAMPANHA.rotuloCandidatura, icon: TrendingUp },
  { id: "registrations", label: "Cadastros", icon: UsersRound },
  { id: "social", label: "Redes", icon: Share2 },
  { id: "ads", label: "Anúncios", icon: BadgeDollarSign },
  { id: "selection", label: "Seleção", icon: ScanLine },
  { id: "compare", label: "Comparar", icon: GitCompareArrows },
  { id: "oportunidades", label: "Oportunidades", icon: Compass },
  // Mesma tela de Emendas, com o recorte da candidatura fixado. O rótulo curto
  // sai do conf; o título por extenso, também.
  { id: "emendasCandidato", label: `Emendas ${FLEXAO.dela}`, icon: Landmark },
  { id: "history", label: "Histórico", icon: PanelRightOpen },
];

const DEFINICAO_POR_ABA = new Map(
  DEFINICOES_DE_ABA.map((definicao) => [definicao.id, definicao]),
);

/** Os dois grupos, com o rótulo e o ícone que cada botão grande leva. */
const GRUPOS_DO_PAINEL: {
  id: GrupoDoPainel;
  rotulo: string;
  descricao: string;
  icone: typeof LayoutDashboard;
}[] = [
  {
    id: "dados",
    rotulo: "Dados",
    descricao: "território e população",
    icone: MapIcon,
  },
  {
    id: "campanha",
    rotulo: "Campanha",
    descricao: "ferramentas da equipe",
    icone: Briefcase,
  },
];

// A aba "history" não tem botão na fileira do painel: ela é aberta pelo menu
// "três linhas" do cabeçalho (ao lado da marca), que chega aqui pelo uiBus.

// Fontes de ação direta no mapa ou na busca. Só elas contam para a adição
// automática à comparação; fontes de listas dos painéis (workspace, analysis,
// selection) trocam de aba de propósito. "registration" e "polling" entram
// porque o clique no mapa usa essas fontes com essas camadas ativas.
/**
 * Abas que trazem a PRÓPRIA camada ao mapa. Indo para uma destas, quem manda
 * é a camada da aba de destino, então sair da aba dela não reseta o mapa.
 */
const TABS_COM_CAMADA: ReadonlySet<SidebarTab> = new Set([
  "analysis",
  "oportunidades",
  "emendas",
  "emendasCandidato",
  "desastres",
  "elections",
  "registrations",
  "spectrum",
  "polling",
  "candidate",
]);

const MAP_OR_SEARCH_SOURCES: ReadonlySet<SelectionSource> = new Set([
  "map",
  "municipality",
  "cep",
  "place",
  "registration",
  "polling",
]);

export function MunicipalityPanel({
  emendasController,
  desastresController,
  oportunidadesController,
  dataset,
  selected,
  selectionEvent,
  analysisState,
  analysisModel,
  analysisOpenRequest,
  electionDataset,
  electionState,
  electionModel,
  electionOpenRequest,
  registrationState,
  registrationModel,
  registrationMode,
  registrationLoading,
  registrationError,
  registrationLocalRecordCount,
  registrationOpenRequest,
  spectrumContests,
  spectrumRegistry,
  spectrumState,
  spectrumModel,
  spectrumOpenRequest,
  pollingState,
  pollingModel,
  pollingPlacesStatus,
  pollingVotesStatus,
  pollingPlacesMetadata,
  pollingOpenRequest,
  candidateState,
  candidateModel,
  candidateOpenRequest,
  mapShapes,
  selectionIds,
  territorialLocation,
  selectionMapMode,
  selectionOpenRequest,
  onAnalysisMetricChange,
  onAnalysisBandToggle,
  onAnalysisShowAllBands,
  onAnalysisSortChange,
  onAnalysisReset,
  onElectionContestChange,
  onElectionCandidateChange,
  onElectionMetricChange,
  onElectionComparisonContestChange,
  onElectionComparisonCandidateChange,
  onElectionBandToggle,
  onElectionShowAllBands,
  onElectionSortChange,
  onElectionReset,
  onRegistrationMetricChange,
  onRegistrationWindowChange,
  onRegistrationGeographyChange,
  onRegistrationSourceToggle,
  onRegistrationStatusToggle,
  onRegistrationBandToggle,
  onRegistrationShowAllBands,
  onRegistrationSortChange,
  onRegistrationReset,
  onRegistrationAdd,
  onRegistrationImport,
  onRegistrationClearLocal,
  onRegistrationReload,
  onSpectrumContestChange,
  onSpectrumComparisonContestChange,
  onSpectrumMetricChange,
  onSpectrumBandModeChange,
  onSpectrumBandToggle,
  onSpectrumShowAllBands,
  onSpectrumSortChange,
  onSpectrumReset,
  onPollingContestChange,
  onPollingViewModeChange,
  onPollingPartyChange,
  onPollingCandidateContestChange,
  onPollingCandidateRateChange,
  onPollingMunicipalityChange,
  onPollingBandToggle,
  onPollingShowAllBands,
  onPollingSortChange,
  onPollingReset,
  onCandidateContestChange,
  onCandidateMetricChange,
  onMapLayerChange,
  onSelectionSetMapMode,
  onSelectionToggleId,
  onSelectionAddIds,
  onSelectionRemoveId,
  onSelectionClear,
  onClearMunicipality,
  onReset,
  onSelectMunicipality,
}: MunicipalityPanelProps) {
  const [activeTab, setActiveTab] = useState<SidebarTab>("overview");
  /*
    O grupo sobrevive ao fechamento do painel (localStorage), a aba não. São
    escolhas de natureza diferente: o grupo é o CONTEXTO de trabalho — quem
    está operando a campanha volta para a campanha —, e a aba é a pergunta do
    momento, que muda a cada município clicado.
  */
  const { grupo, trocarGrupo } = useGrupoDoPainel();
  const [mobileOpen, setMobileOpen] = useState(false);
  // Histórico do TSE não gerado: a aba segue acessível, mas não pede a camada
  // de eleições ao mapa.
  const electionsPendente = electionModel === null;
  // Trajetória não gerada: a aba segue acessível, mas não pede a camada dela.
  const candidatePendente = candidateModel === null;
  // Nonce > 0 exibe o aviso de limite; cada tentativa reinicia o cronômetro,
  // por isso um contador e não um booleano.
  const [compareLimitNotice, setCompareLimitNotice] = useState(0);
  const handledSelectionSequenceRef = useRef(0);
  // Última seleção considerada pela aba de comparação. Sincronizada com a aba
  // fechada para nunca adicionar retroativamente o município já selecionado.
  const compareHandledSequenceRef = useRef(0);
  const validIds = useMemo(
    () => new Set(Object.keys(dataset.municipalities)),
    [dataset.municipalities],
  );
  const workspace = useTerritorialWorkspace(validIds);
  const recordVisit = workspace.recordVisit;
  const municipalityValues = useMemo(
    () => Object.values(dataset.municipalities),
    [dataset.municipalities],
  );
  const stateBiometricsPct = useMemo(
    () =>
      percentage(
        municipalityValues.reduce(
          (total, municipality) => total + municipality.biometrics,
          0,
        ),
        dataset.metadata.stateElectorate,
      ),
    [dataset.metadata.stateElectorate, municipalityValues],
  );
  const comparisonMunicipalities = workspace.comparison
    .map((id) => dataset.municipalities[id])
    .filter(Boolean);
  const selectedId = selected?.id ?? null;

  /**
   * O que dizer sobre o município selecionado NA ABA ATUAL.
   *
   * Um lugar só decide isso para todas as abas — cada modelo já indexa por
   * código IBGE, então é só perguntar ao modelo certo. Aba sem número para o
   * município declara a ausência em vez de mostrar zero: "sem dado nesta
   * aba" e "recebeu R$ 0" são afirmações diferentes, e a segunda seria
   * falsa.
   */
  const contextoDoMunicipio = useMemo<ContextoDoMunicipio | null>(() => {
    if (!selectedId) return null;

    const buscar = <T extends { municipality: { ibgeCode: string } }>(
      itens: readonly T[] | undefined,
    ) => itens?.find((item) => item.municipality.ibgeCode === selectedId);

    if (activeTab === "analysis") {
      const item = buscar(analysisModel.allItems);
      if (!item) return { rotulo: analysisModel.metric.label, valor: "—", ausente: "Sem dado para este município nesta métrica." };
      return {
        rotulo: analysisModel.metric.label,
        valor: formatAnalysisMetricValue(analysisModel.metric.id, item.value),
        posicao: item.rank,
        band: item.band,
      };
    }

    if (activeTab === "elections" && electionModel) {
      const item = buscar(electionModel.allItems);
      if (!item) return { rotulo: "Votos", valor: "—", ausente: "A candidatura não teve votos apurados aqui." };
      return {
        rotulo: `Votos · ${electionModel.contest.electionYear}`,
        valor: item.votes.toLocaleString("pt-BR"),
        posicao: item.rank,
        band: item.band,
      };
    }

    // As duas abas de emendas leem a MESMA barra de contexto: é o mesmo
    // controller e o mesmo município, só com outro recorte em vigor.
    if (activeTab === "emendas" || activeTab === "emendasCandidato") {
      // O registro sabe mais que o item pintado: Três Palmeiras tem R$ 0
      // municipais e R$ 716 mil supramunicipais — mostrar só o zero (ou
      // "sem emendas") esconderia a metade que importa.
      const registro = emendasController.model.registros.get(selectedId);
      const item = emendasController.model.items.get(selectedId);
      if (!registro && !item)
        return { rotulo: "Emendas", valor: "—", ausente: "Sem emendas destinadas neste recorte." };
      const moeda = new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
        notation: "compact",
        maximumFractionDigits: 1,
      });
      const notas: string[] = [];
      if (registro && registro.supraExcluido > 0) {
        notas.push(
          `${moeda.format(registro.supraExcluido)} destinados a entidades estaduais/regionais sediadas aqui, fora da soma municipal`,
        );
      }
      if (registro?.categoria === "em_revisao") {
        notas.push("Classificação territorial em revisão");
      }
      if (registro?.semDesembolso) {
        notas.push("Valor destinado sem desembolso registrado nesta carga");
      }
      return {
        rotulo:
          registro?.categoria === "registro_supramunicipal"
            ? "Emendas destinadas · registro supramunicipal"
            : "Emendas destinadas",
        valor: moeda.format(item?.value ?? registro?.municipal ?? 0),
        band: item?.band ?? null,
        cor: item ? (emendasController.model.paleta?.[item.band] ?? null) : null,
        nota: notas.length > 0 ? notas.join(" · ") : undefined,
      };
    }

    if (activeTab === "desastres") {
      const value = desastresController.model.valueFor(selectedId);
      return value === null
        ? {
            rotulo: "Desastres",
            valor: "—",
            ausente: "Sem registros municipais S2ID neste recorte.",
          }
        : {
            rotulo: "Desastres",
            valor: formatDesastresValue(desastresController.metric, value),
            band: desastresController.model.items.get(selectedId)?.band ?? null,
          };
    }

    if (activeTab === "registrations") {
      const item = buscar(registrationModel.allItems);
      if (!item) return { rotulo: "Cadastros", valor: "—", ausente: "Nenhum cadastro registrado aqui." };
      return {
        rotulo:
          REGISTRATION_METRICS.find((m) => m.id === registrationModel.metricId)
            ?.label ?? "Cadastros",
        valor: item.value.toLocaleString("pt-BR"),
        posicao: item.rank,
        band: item.band,
      };
    }

    if (activeTab === "spectrum") {
      const item = buscar(spectrumModel.allItems);
      if (!item) return { rotulo: "Espectro", valor: "—", ausente: "Sem apuração para este município." };
      return {
        rotulo:
          SPECTRUM_METRICS.find((m) => m.id === spectrumModel.metricId)?.label ??
          "Espectro",
        valor: formatAnalysisMetricValue("electorate", item.value),
        posicao: item.rank,
        band: item.band,
      };
    }

    if (activeTab === "oportunidades") {
      const item = oportunidadesController.model.items.get(selectedId);
      if (!item)
        return {
          rotulo: "Oportunidade",
          valor: "—",
          ausente:
            "Sem classificação — abaixo do mínimo de votos ou sem razão que o enquadre.",
        };
      return {
        rotulo: "Tipo de território",
        valor: TIPOS_OPORTUNIDADE[item.tipoPrincipal].label,
        cor: CORES_OPORTUNIDADES[item.tipoPrincipal],
        band: 0,
      };
    }

    // Abas sem grandeza municipal (Resumo, Anúncios, Redes, Seleção,
    // Comparar, Histórico): a barra mostra só a identidade e o botão de
    // voltar — que já é mais do que existia.
    return null;
  }, [
    selectedId,
    activeTab,
    analysisModel,
    electionModel,
    emendasController.model,
    desastresController.metric,
    desastresController.model,
    oportunidadesController.model,
    registrationModel,
    spectrumModel,
  ]);
  const isFavorite = selectedId
    ? workspace.favorites.includes(selectedId)
    : false;
  const isCompared = selectedId
    ? workspace.comparison.includes(selectedId)
    : false;
  const comparisonFull =
    workspace.comparison.length >= MAX_COMPARISON_ITEMS;
  const selectionFull =
    selectionIds.length >= MAX_TERRITORIAL_SELECTION;
  const isInSelection = selectedId
    ? selectionIds.includes(selectedId)
    : false;

  useEffect(() => {
    if (
      !selectionEvent ||
      selectionEvent.sequence === handledSelectionSequenceRef.current
    ) {
      return;
    }

    handledSelectionSequenceRef.current = selectionEvent.sequence;
    recordVisit(selectionEvent);
    // Com a comparação aberta, clique e busca não trocam de aba: o município
    // entra na comparação pelo efeito dedicado abaixo.
    if (activeTab === "compare" && MAP_OR_SEARCH_SOURCES.has(selectionEvent.source)) {
      setMobileOpen(true);
      return;
    }
    /*
      A janela de Desastres SOBREVIVE à seleção que ela mesma provocou.

      O ranking dela seleciona com origem "workspace", que cai no ramo
      "overview" logo abaixo — clicar numa cidade da lista fechava a tela que
      existe para mostrar aquela cidade. O detalhe municipal é uma seção DA
      janela, alimentada pelo mesmo controller: a seleção precisa chegar lá,
      não trocar de aba. É o mesmo acordo já feito com a comparação, uma linha
      acima. Enquanto a janela cobre o mapa, nenhuma outra origem de seleção
      alcança este ramo.
    */
    if (activeTab === "desastres") {
      setMobileOpen(true);
      return;
    }
    setActiveTab(
      selectionEvent.source === "election"
        ? "elections"
        : selectionEvent.source === "registration"
          ? "registrations"
          : selectionEvent.source === "spectrum"
            ? "spectrum"
            : selectionEvent.source === "polling"
              ? "polling"
              : "overview",
    );
    setMobileOpen(true);
  }, [activeTab, recordVisit, selectionEvent]);

  const addToComparison = workspace.addToComparison;
  const comparisonIds = workspace.comparison;

  useEffect(() => {
    const sequence = selectionEvent?.sequence ?? 0;
    if (activeTab !== "compare") {
      // Fora da aba, só avança o ponteiro: eventos anteriores à abertura nunca
      // são reprocessados (protege contra o mount e contra troca de abas).
      compareHandledSequenceRef.current = sequence;
      return;
    }
    if (!selectionEvent || sequence === compareHandledSequenceRef.current) {
      return;
    }
    compareHandledSequenceRef.current = sequence;
    if (!MAP_OR_SEARCH_SOURCES.has(selectionEvent.source)) return;
    // Não duplica: quem já está na comparação é ignorado em silêncio.
    if (comparisonIds.includes(selectionEvent.id)) return;
    if (comparisonIds.length >= MAX_COMPARISON_ITEMS) {
      // Cheio: mostra o aviso no painel de comparação em vez de adicionar.
      setCompareLimitNotice((nonce) => nonce + 1);
      return;
    }
    addToComparison(selectionEvent.id);
  }, [activeTab, addToComparison, comparisonIds, selectionEvent]);

  useEffect(() => {
    if (compareLimitNotice === 0) return;
    // O aviso de limite some sozinho depois de alguns segundos.
    const timer = window.setTimeout(() => setCompareLimitNotice(0), 6000);
    return () => window.clearTimeout(timer);
  }, [compareLimitNotice]);

  useEffect(() => {
    if (analysisOpenRequest <= 0) return;
    setActiveTab("analysis");
    setMobileOpen(true);
  }, [analysisOpenRequest]);

  useEffect(() => {
    if (electionOpenRequest <= 0) return;
    setActiveTab("elections");
    setMobileOpen(true);
  }, [electionOpenRequest]);

  useEffect(() => {
    if (registrationOpenRequest <= 0) return;
    setActiveTab("registrations");
    setMobileOpen(true);
  }, [registrationOpenRequest]);

  useEffect(() => {
    if (spectrumOpenRequest <= 0) return;
    setActiveTab("spectrum");
    setMobileOpen(true);
  }, [spectrumOpenRequest]);

  useEffect(() => {
    if (pollingOpenRequest <= 0) return;
    setActiveTab("polling");
    setMobileOpen(true);
  }, [pollingOpenRequest]);

  useEffect(() => {
    if (candidateOpenRequest <= 0) return;
    setActiveTab("candidate");
    setMobileOpen(true);
  }, [candidateOpenRequest]);

  useEffect(() => {
    if (selectionOpenRequest <= 0) return;
    setActiveTab("selection");
    setMobileOpen(true);
  }, [selectionOpenRequest]);

  // Pedidos do menu "três linhas" chegam por aqui. openTabRef evita reassinar
  // o bus a cada render (openTab é recriada sempre).
  const openTabRef = useRef<(tab: SidebarTab) => void>(() => {});
  useEffect(
    () =>
      assinarAbrirAba((aba, modo) => {
        openTabRef.current(aba);
        // Só a gaveta pede página inteira. Clique no mapa NÃO expande — ver o
        // porquê em `ModoDeAbertura`, no uiBus.
        if (modo.expandir) setExpandido(true);
      }),
    [],
  );

  /*
    Página inteira, e não os 360–440px da coluna.

    Reaproveita a moldura das janelas do ☰ (`.stats-window`: fixed, inset 0,
    role="dialog", Escape para sair) em vez de montar uma janela nova. Fazer o
    contrário — extrair Histórico e Desastres para componentes de janela no App
    — exigiria levar junto o dataset territorial de 1,4 MB e o controller que
    PINTA o mapa, os dois nascidos aqui dentro. Seria duplicar a fiação para
    obter a mesma tela.

    Expandir é reversível de propósito: a aba de Desastres existe para comandar
    a camada do mapa, e em página inteira o mapa fica atrás. Quem quer os dois
    ao mesmo tempo recolhe e continua com o painel ancorado.
  */
  const [expandido, setExpandido] = useState(false);
  useEffect(() => {
    if (!expandido) return;
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setExpandido(false);
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [expandido]);

  const openTab = (tab: SidebarTab) => {
    /*
      A grade tem de mostrar a aba que acabou de abrir. Sem isto, um clique no
      mapa que pede "emendas" com o grupo Campanha em vigor trocaria o conteúdo
      do painel e deixaria a grade exibindo outro grupo — aba ativa invisível,
      que é como uma tela parece quebrada sem estar.
    */
    const grupoDoDestino = grupoDaAba(tab);
    if (grupoDoDestino !== null && grupoDoDestino !== grupo) {
      trocarGrupo(grupoDoDestino);
    }

    if (tab === "analysis") onMapLayerChange("analysis");
    if (tab === "elections" && !electionsPendente) onMapLayerChange("election");
    if (tab === "registrations") onMapLayerChange("registration");
    if (tab === "spectrum") onMapLayerChange("spectrum");
    if (tab === "desastres") onMapLayerChange("desastres");
    if (tab === "oportunidades") onMapLayerChange("oportunidades");
    if (tab === "polling") onMapLayerChange("polling");

    /*
      As DUAS abas de emendas dividem um controller só — é o que impede o mapa
      e as duas telas de divergirem. O que a aba escolhe é o RECORTE:
      "Emendas" (Dados) é o panorama do estado e "Emendas <flexão>" (Campanha)
      é o recorte da candidatura, que já existia como guia dentro da mesma aba.

      Entrar na aba de Dados só desfaz o recorte pessoal — um recorte por
      partido ou por parlamentar escolhido ali continua de pé, porque foi
      escolha de quem estava lendo.
    */
    if (tab === "emendas") {
      onMapLayerChange("emendas");
      if (emendasController.state.modo === "candidatura") {
        emendasController.setModo("geral");
      }
    }
    if (tab === "emendasCandidato") {
      onMapLayerChange("emendas");
      emendasController.setModo("candidatura");
    }
    // Com a trajetória pendente, o MunicipalityLayer rebaixa o pedido para a
    // camada padrão. Eleições com histórico pendente conta como aba sem camada.
    const destinoTemCamada =
      TABS_COM_CAMADA.has(tab) && !(tab === "elections" && electionsPendente);
    if (tab === "candidate") {
      onMapLayerChange("candidato");
    } else if (activeTab === "candidate" && !destinoTemCamada) {
      // Sair da aba dela POR ESCOLHA devolve o mapa à camada padrão. Trocas de
      // aba vindas de clique no mapa não passam por aqui, de propósito.
      onMapLayerChange("analysis");
    }
    setActiveTab(tab);
    setMobileOpen(true);
  };
  openTabRef.current = openTab;

  const selectFromWorkspace = (id: string) => {
    setActiveTab("overview");
    setMobileOpen(true);
    onSelectMunicipality(id, "workspace");
  };

  const selectFromAnalysis = (id: string) => {
    setActiveTab("overview");
    setMobileOpen(true);
    onSelectMunicipality(id, "analysis");
  };

  const selectFromSelection = (id: string) => {
    setActiveTab("overview");
    setMobileOpen(true);
    onSelectMunicipality(id, "selection");
  };

  const selectFromElection = (id: string) => {
    setActiveTab("elections");
    setMobileOpen(true);
    onSelectMunicipality(id, "election");
  };

  const selectFromRegistration = (id: string) => {
    setActiveTab("registrations");
    setMobileOpen(true);
    onSelectMunicipality(id, "registration");
  };

  const selectFromSpectrum = (id: string) => {
    setActiveTab("spectrum");
    setMobileOpen(true);
    onSelectMunicipality(id, "spectrum");
  };

  const selectFromPolling = (id: string) => {
    setActiveTab("polling");
    setMobileOpen(true);
    onSelectMunicipality(id, "polling");
  };

  const handleClose = () => {
    // Fechar sai da página inteira junto: um painel que continuasse expandido
    // depois de fechado reapareceria cobrindo o mapa no próximo clique.
    setExpandido(false);
    if (window.matchMedia("(max-width: 760px)").matches) {
      setMobileOpen(false);
      return;
    }

    setActiveTab("overview");
    onReset();
  };

  const handleReset = () => {
    setExpandido(false);
    setActiveTab("overview");
    setMobileOpen(false);
    onReset();
  };

  /* As abas visíveis são as do grupo em vigor, na ordem declarada em
     `painelGrupos.ts`. Aba sem definição de interface é ignorada em silêncio
     — o teste de invariante é que cobre esse caso, não a renderização. */
  const abasDoGrupo = useMemo(
    () =>
      ABAS_POR_GRUPO[grupo]
        .map((id) => DEFINICAO_POR_ABA.get(id))
        .filter((definicao): definicao is SidebarTabDefinition => definicao !== undefined),
    [grupo],
  );

  /* Roving tabindex do tablist de grupos: setas trocam e levam o foco junto,
     Home e End vão às pontas. Sem isto o par de botões seria dois pontos de
     parada do Tab e nenhuma navegação por seta — o que um tablist promete. */
  const botoesDeGrupo = useRef<Array<HTMLButtonElement | null>>([]);
  const aoTeclarNosGrupos = (
    evento: EventoDeTeclado<HTMLButtonElement>,
    indice: number,
  ) => {
    const destinos: Record<string, number> = {
      ArrowRight: indice + 1,
      ArrowDown: indice + 1,
      ArrowLeft: indice - 1,
      ArrowUp: indice - 1,
      Home: 0,
      End: GRUPOS_DO_PAINEL.length - 1,
    };
    const bruto = destinos[evento.key];
    if (bruto === undefined) return;
    evento.preventDefault();
    const total = GRUPOS_DO_PAINEL.length;
    const proximo = ((bruto % total) + total) % total;
    trocarGrupo(GRUPOS_DO_PAINEL[proximo].id);
    botoesDeGrupo.current[proximo]?.focus();
  };

  // Badge de contagem por aba, compartilhado com o menu hambúrguer.
  const tabBadgeCount = (tabId: SidebarTab) =>
    tabId === "compare"
      ? workspace.comparison.length
      : tabId === "selection"
        ? selectionIds.length
        : tabId === "history"
          ? workspace.history.length
          : tabId === "registrations"
            ? registrationModel.coveredMunicipalityCount
            : 0;

  // O hambúrguer herda o estilo "ativo" quando a aba aberta vive dentro dele.

  return (
    <>
      <aside
        className={[
          "municipality-panel",
          selected ? "municipality-panel--open" : "",
          mobileOpen ? "municipality-panel--mobile-open" : "",
          expandido ? "municipality-panel--expandido" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        aria-label="Painel territorial"
        {...(expandido ? { role: "dialog" as const } : {})}
      >
        <div className="sidebar-toolbar">
          <div className="sidebar-navegacao">
            {/*
              UMA fileira para as três escolhas de navegação, e não três
              faixas empilhadas.

              Antes: "Resumo" numa barra de largura total, e abaixo os dois
              grupos como cartões gigantes de 1fr cada — três linhas e ~105px
              de altura para uma escolha entre duas áreas, comidos do espaço
              do conteúdo. O tamanho não vinha de importância nenhuma; vinha
              de `width: 100%` e de uma grade de duas colunas iguais.

              Agora os dois grupos são um segmented control de largura
              NATURAL, "Resumo" é o segmento que os precede no mesmo conjunto,
              e o município em leitura vai para o fim da fileira, onde é
              contexto e não título. A descrição de cada grupo continua
              existindo — no `title` e para leitor de tela —, só deixou de
              ocupar uma segunda linha dentro do botão.
            */}
            <div className="sidebar-segmentos">
              {/*
                Resumo fica FORA dos dois grupos, e por isso não é `role="tab"`:
                não pertence a tablist nenhuma. É o cartão do município clicado —
                contexto do painel inteiro, não uma seção que compita com as
                outras. `aria-current` é o que descreve isso sem mentir a
                estrutura.
              */}
              <button
                type="button"
                className={`sidebar-resumo${activeTab === "overview" ? " is-active" : ""}`}
                aria-current={activeTab === "overview" ? true : undefined}
                aria-controls="sidebar-overview-panel"
                onClick={() => openTab("overview")}
              >
                <LayoutDashboard size={14} aria-hidden />
                <span>{DEFINICAO_POR_ABA.get("overview")?.label}</span>
              </button>

              {/*
                Os dois grupos são um tablist de verdade: cada botão comanda a
                GRADE abaixo, que é o tabpanel dele. Setas, Home e End navegam;
                tabindex roving deixa o Tab entrar no grupo ativo e sair, em vez
                de parar duas vezes.
              */}
              <div className="sidebar-grupos" role="tablist" aria-label="Áreas do painel">
              {GRUPOS_DO_PAINEL.map((definicao, indice) => {
                const Icone = definicao.icone;
                const ativo = grupo === definicao.id;
                /*
                  Trocar de grupo troca a GRADE, não o conteúdo — o conteúdo é
                  do inner tablist, e derrubá-lo a cada troca de grupo faria um
                  clique exploratório apagar a leitura em curso (e repintar o
                  mapa junto). O preço é uma grade sem nenhuma aba marcada; o
                  ponto no outro botão paga esse preço dizendo onde a aba
                  aberta está, em vez de deixar a tela parecer sem estado.
                */
                const guardaAAbaAberta = !ativo && grupoDaAba(activeTab) === definicao.id;
                return (
                  <button
                    key={definicao.id}
                    ref={(elemento) => {
                      botoesDeGrupo.current[indice] = elemento;
                    }}
                    id={`grupo-${definicao.id}-aba`}
                    type="button"
                    role="tab"
                    aria-selected={ativo}
                    aria-controls="sidebar-grupo-painel"
                    tabIndex={ativo ? 0 : -1}
                    /*
                      A descrição saiu de segunda linha dentro do botão e virou
                      title + texto de leitor de tela. Ela é o que separa
                      "Dados" de "Campanha" para quem vê os dois pela primeira
                      vez, então não podia simplesmente sumir — mas pagar uma
                      linha de altura permanente por uma frase que se lê uma
                      vez era o que engordava a fileira.
                    */
                    title={`${definicao.rotulo} — ${definicao.descricao}`}
                    className={[
                      "sidebar-grupo",
                      ativo ? "is-active" : "",
                      guardaAAbaAberta ? "is-com-aba-aberta" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onClick={() => trocarGrupo(definicao.id)}
                    onKeyDown={(evento) => aoTeclarNosGrupos(evento, indice)}
                  >
                    <Icone size={14} aria-hidden />
                    <span className="sidebar-grupo__rotulo">{definicao.rotulo}</span>
                    <span className="sr-only">{` — ${definicao.descricao}`}</span>
                    {guardaAAbaAberta && (
                      <span className="sr-only">
                        {` — a aba aberta (${DEFINICAO_POR_ABA.get(activeTab)?.label ?? ""}) está aqui`}
                      </span>
                    )}
                  </button>
                );
              })}
              </div>

              {/*
                O município em leitura fecha a fileira. Era o `<small>` de
                dentro do botão Resumo, o que fazia o botão crescer para caber
                um nome que não é o rótulo dele. Aqui é contexto ao lado dos
                comandos, e some para a linha de baixo quando a fileira aperta.
              */}
              <small className="sidebar-segmentos__contexto">
                {selected ? selected.name : "nenhum município selecionado"}
              </small>
            </div>

            {/*
              A chave por grupo remonta o bloco a cada troca, que é o que faz a
              animação de entrada rodar. Sem movimento (prefers-reduced-motion)
              o CSS zera a animação e a troca fica instantânea — remontar não
              custa nada aqui, são no máximo oito botões.
            */}
            <div
              key={grupo}
              id="sidebar-grupo-painel"
              role="tabpanel"
              aria-labelledby={`grupo-${grupo}-aba`}
              className="sidebar-grupo-painel"
            >
              <div
                className="sidebar-tabs"
                role="tablist"
                aria-label={`Abas de ${GRUPOS_DO_PAINEL.find((item) => item.id === grupo)?.rotulo}`}
              >
                {abasDoGrupo.map((tab) => {
                  const Icon = tab.icon;
                  const count = tabBadgeCount(tab.id);

                  return (
                    <button
                      id={`sidebar-${tab.id}-tab`}
                      className={activeTab === tab.id ? "sidebar-tab--active" : ""}
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab.id}
                      aria-controls={`sidebar-${tab.id}-panel`}
                      title={
                        tab.id === "elections" && electionsPendente
                          ? "Histórico do TSE ainda não gerado — rode bash gerar_dados.sh"
                        : tab.id === "candidate" && candidatePendente
                          ? `Trajetória ${CAMPANHA.daCandidatura} ainda não gerada — rode bash gerar_dados.sh`
                        : tab.id === "emendasCandidato"
                          ? `Emendas ${CAMPANHA.daCandidatura}: a mesma tela de Emendas, com o recorte pessoal fixado`
                          : undefined
                      }
                      onClick={() => openTab(tab.id)}
                    >
                      <Icon size={15} />
                      <span>{tab.label}</span>
                      {count > 0 && <small>{count}</small>}
                    </button>
                  );
                })}
              </div>

              {/*
                A ponte entre os dois grupos: o município que se está lendo nos
                dados públicos vira prioridade estratégica da campanha sem
                copiar código nem inventar lista — é o MESMO
                `onSelectionToggleId` da aba Seleção, então não há como as duas
                divergirem. Só aparece no grupo Dados, e só com município
                escolhido: é o recorte territorial que se está mandando.
              */}
              {grupo === "dados" && selectedId !== null && (
                <div className="sidebar-ponte" role="status" aria-live="polite">
                  {isInSelection ? (
                    <>
                      <span className="sidebar-ponte__feito">
                        <Check size={14} aria-hidden />
                        Na seleção da campanha
                      </span>
                      <button
                        type="button"
                        className="sidebar-ponte__ir"
                        onClick={() => openTab("selection")}
                      >
                        Ver seleção
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="sidebar-ponte__adicionar"
                      disabled={selectionFull}
                      title={
                        selectionFull
                          ? `A seleção já está com ${MAX_TERRITORIAL_SELECTION} municípios`
                          : undefined
                      }
                      onClick={() => onSelectionToggleId(selectedId)}
                    >
                      <ListPlus size={14} aria-hidden />
                      Adicionar à seleção
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/*
            Expandir e fechar ficam EMPILHADOS numa coluna de 32px, não lado a
            lado. Lado a lado, o botão novo tirava 39px da fileira de abas —
            com 13 abas em cinco colunas isso é ~8px por botão, e no painel de
            360px seis rótulos passavam a truncar. Empilhados, a fileira fica
            com a mesma largura de antes do botão existir.

            O par não vai para dentro de um menu porque, em página inteira,
            recolher é a única saída de volta ao mapa que não fecha o painel.
          */}
          <div className="sidebar-acoes">
            <button
              className="panel-expand"
              type="button"
              onClick={() => setExpandido((atual) => !atual)}
              aria-pressed={expandido}
              title={expandido ? "Voltar ao painel lateral" : "Abrir em página inteira"}
              aria-label={expandido ? "Voltar ao painel lateral" : "Abrir em página inteira"}
            >
              {expandido ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>

            {(selected || activeTab !== "overview" || mobileOpen) && (
              <button
                className="panel-close"
                type="button"
                onClick={handleClose}
                aria-label="Fechar painel lateral"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        {activeTab === "overview" && (
          <OverviewPanel
            metadata={dataset.metadata}
            socioeconomicMetadata={dataset.socioeconomicMetadata}
            selected={selected}
            territorialLocation={territorialLocation}
            stateBiometricsPct={stateBiometricsPct}
            favoritesCount={workspace.favorites.length}
            historyCount={workspace.history.length}
            comparisonCount={workspace.comparison.length}
            selectionCount={selectionIds.length}
            isFavorite={isFavorite}
            isCompared={isCompared}
            isInSelection={isInSelection}
            comparisonFull={comparisonFull}
            selectionFull={selectionFull}
            onToggleFavorite={() => {
              if (selectedId) workspace.toggleFavorite(selectedId);
            }}
            onAddToComparison={() => {
              if (selectedId) workspace.addToComparison(selectedId);
            }}
            onOpenComparison={() => openTab("compare")}
            onOpenHistory={() => openTab("history")}
            onToggleSelection={() => {
              if (selectedId) onSelectionToggleId(selectedId);
            }}
            onOpenSelection={() => openTab("selection")}
            onReset={handleReset}
          />
        )}

        {activeTab === "compare" && (
          <ComparisonPanel
            municipalities={comparisonMunicipalities}
            limitNoticeVisible={compareLimitNotice > 0}
            onSelect={selectFromWorkspace}
            onRemove={workspace.removeFromComparison}
            onClear={workspace.clearComparison}
            onBackToOverview={() => openTab("overview")}
          />
        )}

        {activeTab === "analysis" && (
          <AnalysisPanel
            model={analysisModel}
            state={analysisState}
            mapShapes={mapShapes}
            municipalityCount={dataset.metadata.municipalityCount}
            onMetricChange={onAnalysisMetricChange}
            onToggleBand={onAnalysisBandToggle}
            onShowAllBands={onAnalysisShowAllBands}
            onSortChange={onAnalysisSortChange}
            onReset={onAnalysisReset}
            onSelect={selectFromAnalysis}
          />
        )}

        {selected && (
          <MunicipalityContextBar
            nome={selected.name}
            ibge={selected.id}
            contexto={contextoDoMunicipio}
            onLimpar={onClearMunicipality}
          />
        )}

        {activeTab === "elections" && (
          <ElectionHistoryPanel
            dataset={electionDataset}
            model={electionModel}
            state={electionState}
            mapShapes={mapShapes}
            selectedMunicipalityId={selectedId}
            onContestChange={onElectionContestChange}
            onCandidateChange={onElectionCandidateChange}
            onMetricChange={onElectionMetricChange}
            onComparisonContestChange={onElectionComparisonContestChange}
            onComparisonCandidateChange={onElectionComparisonCandidateChange}
            onToggleBand={onElectionBandToggle}
            onShowAllBands={onElectionShowAllBands}
            onSortChange={onElectionSortChange}
            onReset={onElectionReset}
            onSelect={selectFromElection}
          />
        )}

        {activeTab === "candidate" && (
          <CandidatePanel
            state={candidateState}
            layerModel={candidateModel}
            onContestChange={onCandidateContestChange}
            onMetricChange={onCandidateMetricChange}
            selectedIbge={selected?.id ?? null}
          />
        )}

        {/* Anúncios e Redes não pedem camada nem props: ainda sem fonte de dado. */}
        {activeTab === "ads" && <PaidMediaPanel />}

        {activeTab === "social" && <SocialMediaPanel />}

        {activeTab === "registrations" && (
          <CampaignRegistrationsPanel
            model={registrationModel}
            state={registrationState}
            mode={registrationMode}
            loading={registrationLoading}
            error={registrationError}
            localRecordCount={registrationLocalRecordCount}
            municipalityById={dataset.municipalities}
            selectedMunicipalityId={selectedId}
            onMetricChange={onRegistrationMetricChange}
            onWindowChange={onRegistrationWindowChange}
            onGeographyChange={onRegistrationGeographyChange}
            onToggleSource={onRegistrationSourceToggle}
            onToggleStatus={onRegistrationStatusToggle}
            onToggleBand={onRegistrationBandToggle}
            onShowAllBands={onRegistrationShowAllBands}
            onSortChange={onRegistrationSortChange}
            onReset={onRegistrationReset}
            onSelect={selectFromRegistration}
            onAdd={onRegistrationAdd}
            onImport={onRegistrationImport}
            onClearLocal={onRegistrationClearLocal}
            onReload={onRegistrationReload}
          />
        )}

        {activeTab === "oportunidades" && (
          <OpportunitiesTab
            controller={oportunidadesController}
            onSelectMunicipality={(id) => onSelectMunicipality(id, "workspace")}
          />
        )}

        {/*
          As duas abas de emendas são A MESMA tela, com o mesmo controller: o
          que muda é `recorteFixo`, que tranca o seletor de recorte na guia da
          candidatura. Duplicar o componente para "a versão pessoal" criaria
          dois lugares para o mesmo bug e dois estados para divergirem — e o
          recorte da candidatura já existia dentro desta aba.
        */}
        {(activeTab === "emendas" || activeTab === "emendasCandidato") && (
          <EmendasTab
            controller={emendasController}
            municipioNome={selected?.name ?? null}
            onSelectMunicipality={(id) => onSelectMunicipality(id, "workspace")}
            recorteFixo={activeTab === "emendasCandidato"}
          />
        )}

        {/*
          Desastres NÃO tem corpo aqui: virou janela de página inteira, montada
          fora do <aside> (ver o fim deste componente). Continua sendo uma aba
          de verdade — o botão da fileira segue marcado enquanto a janela está
          aberta, e é ele que traz a camada ao mapa —, mas a tela em si não
          cabia na coluna e passou a se abrir por cima, como Emendas,
          Oportunidades e Estatísticas.
        */}

        {activeTab === "spectrum" && (
          <SpectrumPanel
            contests={spectrumContests}
            registry={spectrumRegistry}
            model={spectrumModel}
            state={spectrumState}
            mapShapes={mapShapes}
            selectedMunicipalityId={selectedId}
            onContestChange={onSpectrumContestChange}
            onComparisonContestChange={onSpectrumComparisonContestChange}
            onMetricChange={onSpectrumMetricChange}
            onBandModeChange={onSpectrumBandModeChange}
            onToggleBand={onSpectrumBandToggle}
            onShowAllBands={onSpectrumShowAllBands}
            onSortChange={onSpectrumSortChange}
            onReset={onSpectrumReset}
            onSelect={selectFromSpectrum}
          />
        )}

        {activeTab === "polling" && (
          <PollingPlacesPanel
            contests={spectrumContests}
            registry={spectrumRegistry}
            model={pollingModel}
            state={pollingState}
            placesStatus={pollingPlacesStatus}
            votesStatus={pollingVotesStatus}
            placesMetadata={pollingPlacesMetadata}
            mapShapes={mapShapes}
            selectedMunicipalityId={selectedId}
            onContestChange={onPollingContestChange}
            onViewModeChange={onPollingViewModeChange}
            onPartyChange={onPollingPartyChange}
            onCandidateContestChange={onPollingCandidateContestChange}
            onCandidateRateChange={onPollingCandidateRateChange}
            onMunicipalityChange={onPollingMunicipalityChange}
            onToggleBand={onPollingBandToggle}
            onShowAllBands={onPollingShowAllBands}
            onSortChange={onPollingSortChange}
            onReset={onPollingReset}
            onSelect={selectFromPolling}
          />
        )}

        {activeTab === "selection" && (
          <SelectionPanel
            municipalityById={dataset.municipalities}
            selectionIds={selectionIds}
            favoriteIds={workspace.favorites}
            stateElectorate={dataset.metadata.stateElectorate}
            year={dataset.metadata.year}
            analysisModel={analysisModel}
            analysisState={analysisState}
            mapMode={selectionMapMode}
            onSetMapMode={onSelectionSetMapMode}
            onSelect={selectFromSelection}
            onRemove={onSelectionRemoveId}
            onAddIds={onSelectionAddIds}
            onClear={onSelectionClear}
          />
        )}

        {activeTab === "history" && (
          <HistoryPanel
            municipalityById={dataset.municipalities}
            history={workspace.history}
            favorites={workspace.favorites}
            comparison={workspace.comparison}
            comparisonFull={comparisonFull}
            onSelect={selectFromWorkspace}
            onToggleFavorite={workspace.toggleFavorite}
            onAddToComparison={workspace.addToComparison}
            onOpenComparison={() => openTab("compare")}
            onClearHistory={workspace.clearHistory}
          />
        )}
      </aside>

      {/*
        A janela de Desastres é IRMÃ do painel, nunca filha.

        `.municipality-panel` é `position: absolute` com `z-index`, e por isso
        abre um contexto de empilhamento próprio: uma `.stats-window` montada
        lá dentro herdaria o z-index do painel e apareceria por baixo das
        legendas e do cabeçalho, apesar do `inset: 0`. Montada aqui fora, ela
        empilha no mesmo nível das janelas do ☰ — que é o que ela é.

        Fechar devolve o painel ao Resumo, e não à aba de Desastres: uma aba
        marcada como aberta cuja tela não está mais na frente é estado
        mentindo sobre si mesmo.
      */}
      {activeTab === "desastres" && (
        <DesastresWindow
          controller={desastresController}
          onSelectMunicipality={(id) => onSelectMunicipality(id, "workspace")}
          onClose={() => setActiveTab("overview")}
        />
      )}

      {!mobileOpen && (
        <button
          className="mobile-workspace-trigger"
          type="button"
          onClick={() => openTab("history")}
        >
          <PanelRightOpen size={17} />
          Territórios
          {workspace.history.length > 0 && (
            <span>{workspace.history.length}</span>
          )}
        </button>
      )}
    </>
  );
}
