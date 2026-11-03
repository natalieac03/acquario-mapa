/**
 * Abas do painel lateral sobre o território. O percentual de biometria do
 * estado é soma estática, calculada uma vez; as ações do Resumo só agem com
 * município selecionado.
 */
import type { SidebarTab } from "../../types/workspace";
import { percentage } from "../../utils/electorate";
import { MAX_TERRITORIAL_SELECTION } from "../../utils/selection";
import { MAX_COMPARISON_ITEMS } from "../../utils/workspace";
import { useAnalise, useSelecao } from "../mapa/contextos";
import { electorateData as dataset } from "../mapa/dadosTerritoriais";
import { ComparisonPanel, HistoryPanel, OverviewPanel, SelectionPanel } from "../panel/abas";
import type { NavegacaoDoPainel } from "./useNavegacaoDoPainel.ts";

let biometriaDoEstado: number | null = null;

function percentualDeBiometria() {
  biometriaDoEstado ??= percentage(
    Object.values(dataset.municipalities).reduce((total, municipality) => total + municipality.biometrics, 0),
    dataset.metadata.stateElectorate,
  );
  return biometriaDoEstado;
}

function useAcoesDoSelecionado() {
  const { selected, workspace, territorialSelection } = useSelecao();
  const selectedId = selected?.id ?? null;
  const naSelecao = (lista: readonly string[]) => (selectedId ? lista.includes(selectedId) : false);
  const comSelecionado = (acao: (id: string) => void) => () => {
    if (selectedId) acao(selectedId);
  };
  return {
    isFavorite: naSelecao(workspace.favorites),
    isCompared: naSelecao(workspace.comparison),
    isInSelection: naSelecao(territorialSelection.ids),
    onToggleFavorite: comSelecionado(workspace.toggleFavorite),
    onAddToComparison: comSelecionado(workspace.addToComparison),
    onToggleSelection: comSelecionado(territorialSelection.toggleId),
  };
}

export function AbaResumo({ navegacao }: { navegacao: NavegacaoDoPainel }) {
  const { selected, territorialLocation, territorialSelection, workspace } = useSelecao();
  const acoes = useAcoesDoSelecionado();
  const { openTab, reiniciar } = navegacao;
  return (
    <OverviewPanel
      metadata={dataset.metadata}
      socioeconomicMetadata={dataset.socioeconomicMetadata}
      selected={selected}
      territorialLocation={territorialLocation}
      stateBiometricsPct={percentualDeBiometria()}
      favoritesCount={workspace.favorites.length}
      historyCount={workspace.history.length}
      comparisonCount={workspace.comparison.length}
      selectionCount={territorialSelection.ids.length}
      isFavorite={acoes.isFavorite}
      isCompared={acoes.isCompared}
      isInSelection={acoes.isInSelection}
      comparisonFull={workspace.comparison.length >= MAX_COMPARISON_ITEMS}
      selectionFull={territorialSelection.ids.length >= MAX_TERRITORIAL_SELECTION}
      onToggleFavorite={acoes.onToggleFavorite}
      onAddToComparison={acoes.onAddToComparison}
      onOpenComparison={() => openTab("compare")}
      onOpenHistory={() => openTab("history")}
      onToggleSelection={acoes.onToggleSelection}
      onOpenSelection={() => openTab("selection")}
      onReset={reiniciar}
    />
  );
}

export function AbaComparar({ navegacao }: { navegacao: NavegacaoDoPainel }) {
  const { workspace } = useSelecao();
  const municipios = workspace.comparison.map((id) => dataset.municipalities[id]).filter(Boolean);
  return (
    <ComparisonPanel
      municipalities={municipios}
      limitNoticeVisible={navegacao.compareLimitNotice > 0}
      onSelect={navegacao.selecionarEm("overview", "workspace")}
      onRemove={workspace.removeFromComparison}
      onClear={workspace.clearComparison}
      onBackToOverview={() => navegacao.openTab("overview")}
    />
  );
}

export function AbaSelecao({ navegacao }: { navegacao: NavegacaoDoPainel }) {
  const { territorialSelection, workspace } = useSelecao();
  const { analysis, analysisModel } = useAnalise();
  return (
    <SelectionPanel
      municipalityById={dataset.municipalities}
      selectionIds={territorialSelection.ids}
      favoriteIds={workspace.favorites}
      stateElectorate={dataset.metadata.stateElectorate}
      year={dataset.metadata.year}
      analysisModel={analysisModel}
      analysisState={analysis.state}
      mapMode={territorialSelection.mapMode}
      onSetMapMode={territorialSelection.setMapMode}
      onSelect={navegacao.selecionarEm("overview", "selection")}
      onRemove={territorialSelection.removeId}
      onAddIds={territorialSelection.addIds}
      onClear={territorialSelection.clear}
    />
  );
}

export function AbaHistorico({ navegacao }: { navegacao: NavegacaoDoPainel }) {
  const { workspace } = useSelecao();
  const abrir = (aba: SidebarTab) => () => navegacao.openTab(aba);
  return (
    <HistoryPanel
      municipalityById={dataset.municipalities}
      history={workspace.history}
      favorites={workspace.favorites}
      comparison={workspace.comparison}
      comparisonFull={workspace.comparison.length >= MAX_COMPARISON_ITEMS}
      onSelect={navegacao.selecionarEm("overview", "workspace")}
      onToggleFavorite={workspace.toggleFavorite}
      onAddToComparison={workspace.addToComparison}
      onOpenComparison={abrir("compare")}
      onClearHistory={workspace.clearHistory}
    />
  );
}
