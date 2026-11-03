/**
 * Abas do painel lateral que trazem a própria camada ao mapa (Análise, Eleições, Candidata,
 * Cadastros, Emendas, Desastres, Espectro, Locais). Desastres é página inteira: vai num portal
 * no body, porque o painel cria contexto de contenção e prenderia o position: fixed nele.
 */
import { createPortal } from "react-dom";
import { EmendasTab } from "../EmendasTab";
import { DesastresWindow } from "../desastres/DesastresWindow";
import { useAnalise, useCadastros, useDesastres, useEleicao, useEmendas, useLocais, useSelecao } from "../mapa/contextos";
import {
  electionData as electionDataset,
  electorateData as dataset,
  spectrumContests,
  spectrumRegistry,
} from "../mapa/dadosTerritoriais";
import {
  AnalysisPanel,
  CampaignRegistrationsPanel,
  CandidatePanel,
  ElectionHistoryPanel,
  PollingPlacesPanel,
  SpectrumPanel,
} from "../panel/abas";
import type { NavegacaoDoPainel } from "./useNavegacaoDoPainel.ts";

type Props = { navegacao: NavegacaoDoPainel };

export function AbaAnalise({ navegacao }: Props) {
  const { analysis, analysisModel } = useAnalise();
  const { malha } = useSelecao();
  return (
    <AnalysisPanel
      model={analysisModel}
      state={analysis.state}
      mapShapes={malha.mapShapes}
      municipalityCount={dataset.metadata.municipalityCount}
      onMetricChange={analysis.setMetricId}
      onToggleBand={analysis.toggleBand}
      onShowAllBands={analysis.showAllBands}
      onSortChange={analysis.setSortDirection}
      onReset={analysis.resetAnalysis}
      onSelect={navegacao.selecionarEm("overview", "analysis")}
    />
  );
}

export function AbaEleicoes({ navegacao }: Props) {
  const { electionHistory, electionModel } = useEleicao();
  const { malha, selected } = useSelecao();
  return (
    <ElectionHistoryPanel
      dataset={electionDataset}
      model={electionModel}
      state={electionHistory.state}
      mapShapes={malha.mapShapes}
      selectedMunicipalityId={selected?.id ?? null}
      onContestChange={electionHistory.setContestId}
      onCandidateChange={electionHistory.setCandidateId}
      onMetricChange={electionHistory.setMetricId}
      onComparisonContestChange={electionHistory.setComparisonContestId}
      onComparisonCandidateChange={electionHistory.setComparisonCandidateId}
      onToggleBand={electionHistory.toggleBand}
      onShowAllBands={electionHistory.showAllBands}
      onSortChange={electionHistory.setSortDirection}
      onReset={electionHistory.reset}
      onSelect={navegacao.selecionarEm("elections", "election")}
    />
  );
}

export function AbaCandidata() {
  const { candidateLayer, candidateModel } = useEleicao();
  return (
    <CandidatePanel
      state={candidateLayer.state}
      layerModel={candidateModel}
      onContestChange={candidateLayer.setContestId}
      onMetricChange={candidateLayer.setMetricId}
    />
  );
}

export function AbaCadastros({ navegacao }: Props) {
  const { registrations, registrationAnalysis, registrationModel } = useCadastros();
  const { selected } = useSelecao();
  return (
    <CampaignRegistrationsPanel
      model={registrationModel}
      state={registrationAnalysis.state}
      mode={registrations.mode}
      loading={registrations.loading}
      error={registrations.error}
      localRecordCount={registrations.localRecordCount}
      municipalityById={dataset.municipalities}
      selectedMunicipalityId={selected?.id ?? null}
      onMetricChange={registrationAnalysis.setMetricId}
      onWindowChange={registrationAnalysis.setWindow}
      onGeographyChange={registrationAnalysis.setGeography}
      onToggleSource={registrationAnalysis.toggleSource}
      onToggleStatus={registrationAnalysis.toggleStatus}
      onToggleBand={registrationAnalysis.toggleBand}
      onShowAllBands={registrationAnalysis.showAllBands}
      onSortChange={registrationAnalysis.setSortDirection}
      onReset={registrationAnalysis.reset}
      onSelect={navegacao.selecionarEm("registrations", "registration")}
      onAdd={registrations.addRegistration}
      onImport={registrations.importRegistrations}
      onClearLocal={registrations.clearLocalAdditions}
      onReload={registrations.reload}
    />
  );
}

export function AbaEmendas() {
  const controller = useEmendas();
  const { selected, handlePanelSelection } = useSelecao();
  return (
    <EmendasTab
      controller={controller}
      municipioNome={selected?.name ?? null}
      onSelectMunicipality={(id) => handlePanelSelection(id, "workspace")}
    />
  );
}

export function AbaDesastres({ navegacao }: Props) {
  const controller = useDesastres();
  const { handlePanelSelection } = useSelecao();
  return createPortal(
    <DesastresWindow
      controller={controller}
      onSelectMunicipality={(id) => handlePanelSelection(id, "workspace")}
      onClose={() => navegacao.openTab("overview")}
    />,
    document.body,
  );
}

export function AbaEspectro({ navegacao }: Props) {
  const { spectrumAnalysis, spectrumModel } = useAnalise();
  const { malha, selected } = useSelecao();
  return (
    <SpectrumPanel
      contests={spectrumContests}
      registry={spectrumRegistry}
      model={spectrumModel}
      state={spectrumAnalysis.state}
      mapShapes={malha.mapShapes}
      selectedMunicipalityId={selected?.id ?? null}
      onContestChange={spectrumAnalysis.setContestId}
      onComparisonContestChange={spectrumAnalysis.setComparisonContestId}
      onMetricChange={spectrumAnalysis.setMetricId}
      onBandModeChange={spectrumAnalysis.setBandMode}
      onToggleBand={spectrumAnalysis.toggleBand}
      onShowAllBands={spectrumAnalysis.showAllBands}
      onSortChange={spectrumAnalysis.setSortDirection}
      onReset={spectrumAnalysis.reset}
      onSelect={navegacao.selecionarEm("spectrum", "spectrum")}
    />
  );
}

export function AbaLocais({ navegacao }: Props) {
  const { polling, pollingModel } = useLocais();
  const { malha, selected } = useSelecao();
  return (
    <PollingPlacesPanel
      contests={spectrumContests}
      registry={spectrumRegistry}
      model={pollingModel}
      state={polling.state}
      placesStatus={polling.placesStatus}
      votesStatus={polling.votesStatus}
      placesMetadata={polling.placesMetadata}
      mapShapes={malha.mapShapes}
      selectedMunicipalityId={selected?.id ?? null}
      onContestChange={polling.setContestId}
      onViewModeChange={polling.setViewMode}
      onPartyChange={polling.setPartyCode}
      onCandidateContestChange={polling.setCandidateContestId}
      onCandidateRateChange={polling.setCandidateRate}
      onMunicipalityChange={polling.setMunicipalityId}
      onToggleBand={polling.toggleBand}
      onShowAllBands={polling.showAllBands}
      onSortChange={polling.setSortDirection}
      onReset={polling.reset}
      onSelect={navegacao.selecionarEm("polling", "polling")}
    />
  );
}
