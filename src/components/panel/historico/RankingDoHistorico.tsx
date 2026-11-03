/** Ranking municipal do histórico, com ordem e barra relativa ao intervalo das faixas em foco. */
import { ArrowDown, ArrowUp, MapPin } from "lucide-react";
import { formatElectionMetricValue } from "../../../utils/elections/index.ts";
import { ELECTORATE_COLORS, formatInteger } from "../../../utils/electorate";
import { INITIAL_RANKING_SIZE } from "./comum.ts";
import type { VisaoDoHistorico } from "../ElectionHistoryPanel.tsx";

export function RankingDoHistorico({ visao }: { visao: VisaoDoHistorico }) {
  const { model, state, onSortChange, onSelect, showAllRanking, setShowAllRanking, visibleRanking, range } = visao;
  return (
    <>
        <section className="analysis-ranking-section">
          <div className="analysis-ranking-header">
            <div><span>Ranking municipal</span><small>{model.metricShortLabel}</small></div>
            <div className="analysis-sort" aria-label="Ordem do ranking">
              <button type="button" className={state.sortDirection === "desc" ? "analysis-sort--active" : ""} onClick={() => onSortChange("desc")}><ArrowDown size={14} /> Maiores</button>
              <button type="button" className={state.sortDirection === "asc" ? "analysis-sort--active" : ""} onClick={() => onSortChange("asc")}><ArrowUp size={14} /> Menores</button>
            </div>
          </div>
          <div className="analysis-ranking-list">
            {visibleRanking.map((item) => {
              const normalized = range === 0 ? 100 : ((item.value - model.focusedMinimum) / range) * 100;
              return (
                <button type="button" key={item.municipality.ibgeCode} onClick={() => onSelect(item.municipality.ibgeCode)}>
                  <span className="analysis-rank-number">#{item.rank}</span>
                  <span className="analysis-rank-main">
                    <span><strong>{item.municipality.name}</strong><em>{formatElectionMetricValue(model.metricId, item.value)}</em></span>
                    <span className="analysis-rank-track" aria-hidden="true"><span style={{ width: `${Math.max(7, normalized)}%`, backgroundColor: ELECTORATE_COLORS[item.band] }} /></span>
                  </span>
                  <MapPin size={14} />
                </button>
              );
            })}
          </div>
          {model.filteredItems.length > INITIAL_RANKING_SIZE && (
            <button className="analysis-ranking-toggle" type="button" onClick={() => setShowAllRanking((current) => !current)}>
              {showAllRanking ? "Mostrar somente os 10 primeiros" : `Ver todos os ${formatInteger(model.filteredItems.length)}`}
            </button>
          )}
        </section>
    </>
  );
}
