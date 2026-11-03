/**
 * Ranking municipal da métrica de cadastros, com ordem e "ver todos".
 */
import { ArrowDown, ArrowUp, MapPin } from "lucide-react";
import { ELECTORATE_COLORS } from "../../../utils/electorate";
import { formatRegistrationMetricValue } from "../../../utils/registrations/index.ts";
import { INITIAL_RANKING_SIZE } from "./comum.ts";
import type { VisaoDosCadastros } from "../CampaignRegistrationsPanel.tsx";

export function RankingDosCadastros({ visao }: { visao: VisaoDosCadastros }) {
  const { model, state, onSortChange, onSelect, showAllRanking, setShowAllRanking, visibleRanking } = visao;
  return (
    <>
        <section className="analysis-ranking-section">
          <div className="analysis-ranking-header">
            <div><span>Ranking municipal</span><small>{model.metricShortLabel}</small></div>
            <div className="analysis-sort">
              <button type="button" className={state.sortDirection === "desc" ? "analysis-sort--active" : ""} onClick={() => onSortChange("desc")}><ArrowDown size={14} /> Maiores</button>
              <button type="button" className={state.sortDirection === "asc" ? "analysis-sort--active" : ""} onClick={() => onSortChange("asc")}><ArrowUp size={14} /> Menores</button>
            </div>
          </div>
          <div className="analysis-ranking-list">
            {visibleRanking.map((item) => (
              <button type="button" key={item.municipality.ibgeCode} onClick={() => onSelect(item.municipality.ibgeCode)}>
                <span className="analysis-rank-number">#{item.rank}</span>
                <span className="analysis-rank-main">
                  <span><strong>{item.municipality.name}</strong><em>{formatRegistrationMetricValue(state.metricId, item.value)}</em></span>
                  <span className="analysis-rank-track"><span style={{ width: `${Math.max(7, (item.value / Math.max(1, model.filteredItems[0]?.value ?? 1)) * 100)}%`, backgroundColor: ELECTORATE_COLORS[item.band ?? 0] }} /></span>
                </span>
                <MapPin size={14} />
              </button>
            ))}
          </div>
          {model.filteredItems.length > INITIAL_RANKING_SIZE && <button className="analysis-ranking-toggle" type="button" onClick={() => setShowAllRanking((current) => !current)}>{showAllRanking ? "Mostrar somente os 10 primeiros" : `Ver todos os ${model.filteredItems.length}`}</button>}
        </section>
    </>
  );
}
