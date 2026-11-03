/**
 * Título da aba Análise com o botão de restaurar a análise padrão.
 */
import { RotateCcw } from "lucide-react";
import type { VisaoDaAnalise } from "../AnalysisPanel.tsx";

export function CabecalhoDaAnalise({ visao }: { visao: VisaoDaAnalise }) {
  const { onReset } = visao;
  return (
    <>
        <div className="workspace-view-header">
          <div>
            <span className="panel-eyebrow">Exploração dos dados</span>
            <h2>Análise territorial</h2>
          </div>
          <button
            className="workspace-clear-button analysis-reset-button"
            type="button"
            onClick={onReset}
            aria-label="Restaurar análise padrão"
            title="Restaurar análise padrão"
          >
            <RotateCcw size={16} />
          </button>
        </div>

        <p className="workspace-description">
          Troque a lente do mapa, destaque faixas e abra municípios diretamente
          pelo ranking.
        </p>
    </>
  );
}
