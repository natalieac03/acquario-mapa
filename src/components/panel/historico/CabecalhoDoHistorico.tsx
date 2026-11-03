/**
 * Título do histórico de votação, botão de restaurar o padrão e a descrição da camada.
 * A descrição não cita anos fixos: a lista de pleitos vem do próprio snapshot.
 */
import { RotateCcw } from "lucide-react";
import type { VisaoDoHistorico } from "../ElectionHistoryPanel.tsx";

export function CabecalhoDoHistorico({ visao }: { visao: VisaoDoHistorico }) {
  const { onReset } = visao;
  return (
    <>
        <div className="workspace-view-header">
          <div>
            <span className="panel-eyebrow">Resultados oficiais agregados</span>
            <h2>Histórico de votação</h2>
          </div>
          <button
            className="workspace-clear-button analysis-reset-button"
            type="button"
            onClick={onReset}
            aria-label="Restaurar histórico padrão"
            title="Restaurar histórico padrão"
          >
            <RotateCcw size={16} />
          </button>
        </div>

        <p className="workspace-description">
          Consulte Presidente e Governador, compare participações municipais e
          abra qualquer território pelo ranking. Eleições municipais (Prefeito e
          Vereador) ficam nas camadas Espectro e Locais.
        </p>
    </>
  );
}
