/** Visão geral do estado quando nenhum município está aberto, com atalhos para comparação, histórico e recorte. */
import { ESTADO } from "../../../config/estado.ts";
import { Bookmark } from "lucide-react";
import { GitCompareArrows } from "lucide-react";
import { History } from "lucide-react";
import { MapPinned } from "lucide-react";
import { ScanLine } from "lucide-react";
import { formatInteger } from "../../../utils/electorate";
import type { OverviewPanelProps } from "../OverviewPanel.tsx";

export function EstadoSemSelecao({ metadata, socioeconomicMetadata, favoritesCount, historyCount, comparisonCount, selectionCount, onOpenComparison, onOpenHistory, onOpenSelection }: OverviewPanelProps) {
  return (
  <div className="sidebar-view" role="tabpanel" id="sidebar-overview-panel">
    <div className="panel-icon">
      <MapPinned size={22} />
    </div>
    <span className="panel-eyebrow">{ESTADO.nome}</span>
    <h2>{formatInteger(metadata.stateElectorate)}</h2>
    <p className="state-total-label">eleitores aptos em 2026</p>

    <div className="state-summary">
      <div>
        <strong>{metadata.municipalityCount}</strong>
        <span>municípios</span>
      </div>
      <div>
        <strong>{formatInteger(metadata.processedRows)}</strong>
        <span>registros processados</span>
      </div>
    </div>

    <p className="panel-help">
      Pesquise ou clique em um município para abrir seu perfil territorial.
      Os atalhos abaixo ficam salvos neste navegador.
    </p>

    <div className="workspace-shortcuts">
      <button type="button" onClick={onOpenHistory}>
        <History size={17} />
        <span>
          <strong>{historyCount}</strong>
          recentes
        </span>
      </button>
      <button type="button" onClick={onOpenHistory}>
        <Bookmark size={17} />
        <span>
          <strong>{favoritesCount}</strong>
          salvos
        </span>
      </button>
      <button type="button" onClick={onOpenComparison}>
        <GitCompareArrows size={17} />
        <span>
          <strong>{comparisonCount}</strong>
          comparando
        </span>
      </button>
      <button type="button" onClick={onOpenSelection}>
        <ScanLine size={17} />
        <span>
          <strong>{selectionCount}</strong>
          no recorte
        </span>
      </button>
    </div>

    <div className="panel-source panel-source--stacked">
      <span>Dados oficiais do TSE · extração de {metadata.profileGeneratedAt}</span>
      <a href={socioeconomicMetadata.sourceUrl} target="_blank" rel="noreferrer">
        IBGE · {socioeconomicMetadata.indicatorCount} indicadores oficiais
      </a>
    </div>
  </div>
  );
}
