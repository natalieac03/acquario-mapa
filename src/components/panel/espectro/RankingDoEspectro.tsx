/** Ranking municipal do espectro, com ordem crescente/decrescente e barra relativa ao intervalo das faixas em foco. */
import { ArrowDown, ArrowUp, MapPin } from "lucide-react";
import { formatInteger } from "../../../utils/electorate";
import { formatSpectrumValue } from "../../../utils/spectrum/index.ts";
import { INITIAL_RANKING_SIZE } from "./visao.ts";
import type { VisaoDoEspectro } from "./visao.ts";

export function RankingDoEspectro({ visao }: { visao: VisaoDoEspectro }) {
  const { model, state, onShowAllBands, onSortChange, onSelect, showAllRanking, setShowAllRanking, visibleRanking, range, metricColors } = visao;
  return (
    <>
        <section className="analysis-ranking-section">
          <div className="analysis-ranking-header">
            <div>
              <span>Ranking municipal</span>
              <small>{model.metricShortLabel}</small>
            </div>
            <div className="analysis-sort" aria-label="Ordem do ranking">
              <button
                type="button"
                className={state.sortDirection === "desc" ? "analysis-sort--active" : ""}
                onClick={() => onSortChange("desc")}
              >
                <ArrowDown size={14} /> Maiores
              </button>
              <button
                type="button"
                className={state.sortDirection === "asc" ? "analysis-sort--active" : ""}
                onClick={() => onSortChange("asc")}
              >
                <ArrowUp size={14} /> Menores
              </button>
            </div>
          </div>
          {model.filteredItems.length === 0 ? (
            <div className="analysis-ranking-empty">
              <span>Nenhum município no recorte atual.</span>
              <button type="button" onClick={onShowAllBands}>
                Mostrar todas as faixas
              </button>
            </div>
          ) : (
            <div className="analysis-ranking-list">
              {visibleRanking.map((item) => {
                const value = item.value ?? 0;
                const normalized =
                  range === 0 ? 100 : ((value - model.focusedMinimum) / range) * 100;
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
                        <em>{formatSpectrumValue(model.metricId, value)}</em>
                      </span>
                      <span className="analysis-rank-track" aria-hidden="true">
                        <span
                          style={{
                            width: `${Math.max(7, normalized)}%`,
                            backgroundColor: metricColors[item.band],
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
