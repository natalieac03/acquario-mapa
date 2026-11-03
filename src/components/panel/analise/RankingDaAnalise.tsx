/**
 * Ranking dos municípios no recorte da aba Análise, com ordem e "ver todos".
 */
import { ArrowDown, ArrowUp, MapPin } from "lucide-react";
import { formatAnalysisMetricValue } from "../../../utils/analysis/index.ts";
import { ELECTORATE_COLORS, formatInteger } from "../../../utils/electorate";
import { INITIAL_RANKING_SIZE } from "./comum.ts";
import type { VisaoDaAnalise } from "../AnalysisPanel.tsx";

export function RankingDaAnalise({ visao }: { visao: VisaoDaAnalise }) {
  const { model, state, onShowAllBands, onSortChange, onSelect, showAllRanking, setShowAllRanking, visibleRanking, range } = visao;
  return (
    <>
        <section className="analysis-ranking-section">
          <div className="analysis-ranking-header">
            <div>
              <span>Ranking no recorte</span>
              <small>{model.metric.shortLabel}</small>
            </div>
            <div className="analysis-sort" aria-label="Ordem do ranking">
              <button
                type="button"
                className={state.sortDirection === "desc" ? "analysis-sort--active" : ""}
                aria-pressed={state.sortDirection === "desc"}
                onClick={() => onSortChange("desc")}
                title="Maiores primeiro"
              >
                <ArrowDown size={14} />
                Maiores
              </button>
              <button
                type="button"
                className={state.sortDirection === "asc" ? "analysis-sort--active" : ""}
                aria-pressed={state.sortDirection === "asc"}
                onClick={() => onSortChange("asc")}
                title="Menores primeiro"
              >
                <ArrowUp size={14} />
                Menores
              </button>
            </div>
          </div>

          {visibleRanking.length === 0 ? (
            <div className="analysis-ranking-empty">
              Nenhum município pertence às faixas selecionadas.
              <button type="button" onClick={onShowAllBands}>
                Mostrar todas as faixas
              </button>
            </div>
          ) : (
            <div className="analysis-ranking-list">
              {visibleRanking.map((item) => {
                const normalized =
                  range === 0
                    ? 100
                    : ((item.value - model.focusedMinimum) / range) * 100;
                return (
                  <button
                    type="button"
                    key={item.municipality.ibgeCode}
                    onClick={() => onSelect(item.municipality.ibgeCode)}
                  >
                    <span className="analysis-rank-number">#{item.rank}</span>
                    <span className="analysis-rank-main">
                      <span>
                        <strong>{item.municipality.name}</strong>
                        <em>
                          {formatAnalysisMetricValue(state.metricId, item.value)}
                        </em>
                      </span>
                      <span className="analysis-rank-track" aria-hidden="true">
                        <span
                          style={{
                            width: `${Math.max(7, normalized)}%`,
                            backgroundColor: ELECTORATE_COLORS[item.band],
                          }}
                        />
                      </span>
                    </span>
                    <MapPin size={14} />
                  </button>
                );
              })}
            </div>
          )}

          {model.filteredItems.length > INITIAL_RANKING_SIZE && (
            <button
              className="analysis-ranking-toggle"
              type="button"
              onClick={() => setShowAllRanking((current) => !current)}
            >
              {showAllRanking
                ? "Mostrar somente os 10 primeiros"
                : `Ver todos os ${formatInteger(model.filteredItems.length)}`}
            </button>
          )}
        </section>
    </>
  );
}
