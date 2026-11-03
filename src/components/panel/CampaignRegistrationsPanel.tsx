/**
 * Aba Cadastros: modo da base, filtros, faixas, ranking e agrupamentos dos cadastros
 * agregados da campanha, com o formulário de inclusão e importação.
 */
import { INITIAL_RANKING_SIZE } from "./cadastros/comum.ts";
import { useMemo, useState } from "react";
import type { AnalysisBand, AnalysisSortDirection } from "../../types/analysis";
import type { MunicipalityProfile } from "../../types/electorate";
import type {
  RegistrationCreateInput,
  RegistrationDataMode,
  RegistrationFollowUpStatus,
  RegistrationMetricId,
  RegistrationModel,
  RegistrationSource,
  RegistrationState,
  RegistrationWindow,
} from "../../types/registrations";
import { ALL_ANALYSIS_BANDS } from "../../utils/analysis/index.ts";
import { normalizeNeighborhoodKey } from "../../utils/registrations/index.ts";
import { useFormularioDeCadastro } from "./cadastros/useFormularioDeCadastro.ts";
import { CabecalhoDosCadastros } from "./cadastros/CabecalhoDosCadastros.tsx";
import { ModoDaBase } from "./cadastros/ModoDaBase.tsx";
import { MetricaDoMapa } from "./cadastros/MetricaDoMapa.tsx";
import { ResumoDosCadastros } from "./cadastros/ResumoDosCadastros.tsx";
import { FiltrosDosCadastros } from "./cadastros/FiltrosDosCadastros.tsx";
import { FaixasDosCadastros } from "./cadastros/FaixasDosCadastros.tsx";
import { AgrupamentosDosCadastros } from "./cadastros/AgrupamentosDosCadastros.tsx";
import { RankingDosCadastros } from "./cadastros/RankingDosCadastros.tsx";
import { AcoesDosCadastros } from "./cadastros/AcoesDosCadastros.tsx";
import { AvisosDosCadastros } from "./cadastros/AvisosDosCadastros.tsx";
import { NotaDosCadastros } from "./cadastros/NotaDosCadastros.tsx";

type Props = {
  model: RegistrationModel;
  state: RegistrationState;
  mode: RegistrationDataMode;
  loading: boolean;
  error: string | null;
  localRecordCount: number;
  municipalityById: Record<string, MunicipalityProfile>;
  selectedMunicipalityId: string | null;
  onMetricChange: (metric: RegistrationMetricId) => void;
  onWindowChange: (window: RegistrationWindow) => void;
  onGeographyChange: (
    municipalityId: string | null,
    neighborhood?: string | null,
    cepPrefix?: string | null,
  ) => void;
  onToggleSource: (source: RegistrationSource) => void;
  onToggleStatus: (status: RegistrationFollowUpStatus) => void;
  onToggleBand: (band: AnalysisBand) => void;
  onShowAllBands: () => void;
  onSortChange: (direction: AnalysisSortDirection) => void;
  onReset: () => void;
  onSelect: (id: string) => void;
  onAdd: (input: RegistrationCreateInput) => Promise<unknown>;
  onImport: (inputs: RegistrationCreateInput[]) => Promise<number>;
  onClearLocal: () => void;
  onReload: () => void;
};



function useVisao({
  model,
  state,
  mode,
  loading,
  error,
  localRecordCount,
  municipalityById,
  selectedMunicipalityId,
  onMetricChange,
  onWindowChange,
  onGeographyChange,
  onToggleSource,
  onToggleStatus,
  onToggleBand,
  onShowAllBands,
  onSortChange,
  onReset,
  onSelect,
  onAdd,
  onImport,
  onClearLocal,
  onReload,
}: Props) {
  const {
    fileInputRef, showForm, setShowForm, cep, setCep, externalReference, setExternalReference, source, setSource,
    followUpStatus, setFollowUpStatus, consentChannel, setConsentChannel, consentVersion, setConsentVersion,
    retentionUntil, setRetentionUntil, consentConfirmed, setConsentConfirmed, resolvedCep, setResolvedCep,
    working, feedback, feedbackError,
    showFeedback, handleCepLookup, handleSubmit, handleImport, handleExport, handleTemplate,
  } = useFormularioDeCadastro({ model, state, municipalityById, onAdd, onImport });
  const [showAllRanking, setShowAllRanking] = useState(false);
  const allBandsActive = state.activeBands.length === ALL_ANALYSIS_BANDS.length;
  const visibleRanking = showAllRanking
    ? model.filteredItems
    : model.filteredItems.slice(0, INITIAL_RANKING_SIZE);
  const detailMunicipalityId = state.municipalityId ?? selectedMunicipalityId;
  const selectedItem = model.allItems.find(
    (item) => item.municipality.ibgeCode === detailMunicipalityId,
  );
  const focusedMunicipalityId = state.municipalityId ?? selectedMunicipalityId;
  const selectedClusters = useMemo(
    () =>
      model.clusters
        .filter((cluster) =>
          focusedMunicipalityId
            ? cluster.municipalityId === focusedMunicipalityId
            : true,
        )
        .slice()
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
    [focusedMunicipalityId, model.clusters],
  );
  const geographyClusters = model.availableClusters.filter(
    (cluster) => cluster.municipalityId === state.municipalityId,
  );
  const stateNeighborhoodKey = state.neighborhood
    ? normalizeNeighborhoodKey(state.neighborhood)
    : null;
  const activeGeographyCluster = model.availableClusters.find(
    (cluster) =>
      cluster.municipalityId === state.municipalityId &&
      cluster.neighborhoodKey === stateNeighborhoodKey &&
      cluster.cepPrefix === state.cepPrefix,
  );
  const geographyFilterActive = Boolean(
    state.municipalityId && (state.neighborhood || state.cepPrefix),
  );
  const geographyFilterEmpty =
    geographyFilterActive && model.filteredRecordCount === 0;


  return { model, state, mode, loading, error, localRecordCount, municipalityById, selectedMunicipalityId, onMetricChange, onWindowChange, onGeographyChange, onToggleSource, onToggleStatus, onToggleBand, onShowAllBands, onSortChange, onReset, onSelect, onAdd, onImport, onClearLocal, onReload, fileInputRef, showForm, setShowForm, cep, setCep, externalReference, setExternalReference, source, setSource, followUpStatus, setFollowUpStatus, consentChannel, setConsentChannel, consentVersion, setConsentVersion, retentionUntil, setRetentionUntil, consentConfirmed, setConsentConfirmed, resolvedCep, setResolvedCep, working, feedback, feedbackError, showFeedback, handleCepLookup, handleSubmit, handleImport, handleExport, handleTemplate, showAllRanking, setShowAllRanking, allBandsActive, visibleRanking, detailMunicipalityId, selectedItem, focusedMunicipalityId, selectedClusters, geographyClusters, stateNeighborhoodKey, activeGeographyCluster, geographyFilterActive, geographyFilterEmpty };
}

export type VisaoDosCadastros = ReturnType<typeof useVisao>;

export function CampaignRegistrationsPanel(props: Props) {
  const visao = useVisao(props);

  return (
    <div className="sidebar-view" role="tabpanel" id="sidebar-registrations-panel">
      <CabecalhoDosCadastros visao={visao} />

      <ModoDaBase visao={visao} />

      <MetricaDoMapa visao={visao} />

      <ResumoDosCadastros visao={visao} />

      <FiltrosDosCadastros visao={visao} />

      <FaixasDosCadastros visao={visao} />

      <AgrupamentosDosCadastros visao={visao} />

      <RankingDosCadastros visao={visao} />

      <AcoesDosCadastros visao={visao} />
      <AvisosDosCadastros visao={visao} />

      <NotaDosCadastros />
    </div>
  );
}
