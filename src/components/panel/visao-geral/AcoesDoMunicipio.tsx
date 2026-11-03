/** Ações sobre o município aberto: comparar, adicionar ao recorte e salvar (respeitando os limites de cada lista). */
import { Bookmark, BookmarkCheck, GitCompareArrows, RotateCcw, ScanLine } from "lucide-react";
import type { VisaoDoPerfil } from "../OverviewPanel.tsx";

export function AcoesDoMunicipio({ visao }: { visao: VisaoDoPerfil }) {
  const { isFavorite, isCompared, isInSelection, comparisonFull, selectionFull, onToggleFavorite, onAddToComparison, onOpenComparison, onToggleSelection, onOpenSelection, onReset } = visao;
  return (
    <>
        <div className="panel-action-row">
          <button
            className="panel-action-button"
            type="button"
            onClick={isCompared ? onOpenComparison : onAddToComparison}
            disabled={!isCompared && comparisonFull}
          >
            <GitCompareArrows size={16} />
            {isCompared
              ? "Ver comparação"
              : comparisonFull
                ? "Limite de 3"
                : "Comparar"}
          </button>
          <button
            className="panel-action-button"
            type="button"
            onClick={isInSelection ? onOpenSelection : onToggleSelection}
            disabled={!isInSelection && selectionFull}
          >
            <ScanLine size={16} />
            {isInSelection
              ? "No recorte"
              : selectionFull
                ? "Limite de 30"
                : "Adicionar"}
          </button>
          <button
            className="panel-action-button"
            type="button"
            onClick={onToggleFavorite}
          >
            {isFavorite ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
            {isFavorite ? "Salvo" : "Salvar"}
          </button>
        </div>

        <button className="reset-button" type="button" onClick={onReset}>
          <RotateCcw size={17} />
          Voltar para todo o estado
        </button>
    </>
  );
}
