/**
 * Aba Recorte: conjunto de municípios montado à mão ou clicando no mapa, com resumo
 * do eleitorado e da análise atual.
 */
import { MousePointer2, Sparkles, Star, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { AnalysisModel, AnalysisState } from "../../types/analysis";
import type { MunicipalityProfile } from "../../types/electorate";
import {
  aggregateTerritorialSelection,
  createSharedWorkspaceUrl,
  createTerritorialSelectionCsv,
  getTerritorialSelectionCsvFilename,
  MAX_TERRITORIAL_SELECTION,
} from "../../utils/selection";
import { copyTextToClipboard, downloadTextFile } from "../../utils/browser";
import { ConteudoDoRecorte } from "./recorte/ConteudoDoRecorte.tsx";

type SelectionPanelProps = {
  municipalityById: Record<string, MunicipalityProfile>;
  selectionIds: string[];
  favoriteIds: string[];
  stateElectorate: number;
  year: number;
  analysisModel: AnalysisModel;
  analysisState: AnalysisState;
  mapMode: boolean;
  onSetMapMode: (active: boolean) => void;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onAddIds: (ids: string[]) => void;
  onClear: () => void;
};

function useVisao({
  municipalityById,
  selectionIds,
  favoriteIds,
  stateElectorate,
  year,
  analysisModel,
  analysisState,
  mapMode,
  onSetMapMode,
  onSelect,
  onRemove,
  onAddIds,
  onClear,
}: SelectionPanelProps) {
  const [feedback, setFeedback] = useState("");
  const municipalities = useMemo(
    () =>
      selectionIds
        .map((id) => municipalityById[id])
        .filter((item): item is MunicipalityProfile => Boolean(item)),
    [municipalityById, selectionIds],
  );
  const sortedMunicipalities = useMemo(
    () =>
      municipalities
        .slice()
        .sort(
          (a, b) =>
            b.electorate - a.electorate ||
            a.name.localeCompare(b.name, "pt-BR"),
        ),
    [municipalities],
  );
  const summary = useMemo(
    () => aggregateTerritorialSelection(municipalities, stateElectorate),
    [municipalities, stateElectorate],
  );
  const selectedSet = new Set(selectionIds);
  const analysisCandidates = analysisModel.filteredItems
    .map((item) => item.municipality.ibgeCode)
    .filter((id) => !selectedSet.has(id))
    .slice(0, 10);
  const favoriteCandidates = favoriteIds.filter((id) => !selectedSet.has(id));
  const availableSlots = MAX_TERRITORIAL_SELECTION - selectionIds.length;

  const handleShare = async () => {
    if (selectionIds.length === 0 || typeof window === "undefined") return;
    const url = createSharedWorkspaceUrl(
      window.location.href,
      analysisState,
      selectionIds,
    );
    const copied = await copyTextToClipboard(url);
    setFeedback(
      copied
        ? "Link copiado com o recorte e a análise atual."
        : "Não foi possível copiar o link neste navegador.",
    );
  };

  const handleExport = () => {
    if (municipalities.length === 0) return;
    downloadTextFile(
      createTerritorialSelectionCsv(municipalities, year),
      getTerritorialSelectionCsvFilename(),
      "text/csv;charset=utf-8",
    );
    setFeedback(`${municipalities.length} municípios exportados em CSV.`);
  };

  return { municipalityById, selectionIds, favoriteIds, stateElectorate, year, analysisModel, analysisState, mapMode, onSetMapMode, onSelect, onRemove, onAddIds, onClear, feedback, setFeedback, municipalities, sortedMunicipalities, summary, selectedSet, analysisCandidates, favoriteCandidates, availableSlots, handleShare, handleExport };
}

export type VisaoDoRecorte = ReturnType<typeof useVisao>;

export function SelectionPanel(props: SelectionPanelProps) {
  const visao = useVisao(props);
  const { selectionIds, analysisModel, mapMode, onSetMapMode, onAddIds, onClear, feedback, analysisCandidates, favoriteCandidates, availableSlots } = visao;

  return (
    <div className="sidebar-view" role="tabpanel" id="sidebar-selection-panel">
      <div className="workspace-view-header">
        <div>
          <span className="panel-eyebrow">Grupo personalizado</span>
          <h2>Recorte territorial</h2>
        </div>
        {selectionIds.length > 0 && (
          <button
            className="workspace-clear-button"
            type="button"
            onClick={onClear}
            aria-label="Limpar recorte territorial"
            title="Limpar recorte"
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>

      <p className="workspace-description">
        Reúna até {MAX_TERRITORIAL_SELECTION} municípios e calcule um perfil
        agregado usando os totais oficiais.
      </p>

      <button
        className={`selection-map-mode ${mapMode ? "selection-map-mode--active" : ""}`}
        type="button"
        aria-pressed={mapMode}
        onClick={() => onSetMapMode(!mapMode)}
      >
        <span>
          <MousePointer2 size={18} />
          <span>
            <strong>Selecionar direto no mapa</strong>
            <small>
              {mapMode
                ? "Ativo: clique nos municípios para alternar"
                : "Ative e depois clique nos polígonos"}
            </small>
          </span>
        </span>
        <em>{mapMode ? "Ativo" : "Ativar"}</em>
      </button>

      <div className="selection-quick-actions">
        <button
          type="button"
          disabled={analysisCandidates.length === 0 || availableSlots === 0}
          onClick={() => onAddIds(analysisCandidates)}
        >
          <Sparkles size={15} />
          <span>
            <strong>10 primeiros da Análise</strong>
            <small>{analysisModel.metric.shortLabel}</small>
          </span>
        </button>
        <button
          type="button"
          disabled={favoriteCandidates.length === 0 || availableSlots === 0}
          onClick={() => onAddIds(favoriteCandidates)}
        >
          <Star size={15} />
          <span>
            <strong>Adicionar favoritos</strong>
            <small>{favoriteCandidates.length} disponíveis</small>
          </span>
        </button>
      </div>

      <ConteudoDoRecorte visao={visao} />

      <div className="selection-feedback" role="status" aria-live="polite">
        {feedback}
      </div>
      <p className="comparison-note selection-note">
        Percentuais do grupo usam somas ponderadas. O link contém apenas códigos
        municipais e preferências da análise; não inclui buscas ou dados pessoais.
      </p>
    </div>
  );
}
