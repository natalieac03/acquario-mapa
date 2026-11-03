/** Faixas do histórico em foco: liga e desliga cada faixa no mapa e mostra quantos municípios caem nela. */
import { SlidersHorizontal } from "lucide-react";
import { ALL_ANALYSIS_BANDS } from "../../../utils/analysis/index.ts";
import { getElectionRangeLabel } from "../../../utils/elections/index.ts";
import { ELECTORATE_COLORS } from "../../../utils/electorate";
import type { VisaoDoHistorico } from "../ElectionHistoryPanel.tsx";

export function FaixasDoHistorico({ visao }: { visao: VisaoDoHistorico }) {
  const { model, state, onToggleBand, onShowAllBands, allBandsActive } = visao;
  return (
    <>
        <section className="analysis-filter-section">
          <div className="analysis-section-heading">
            <span><SlidersHorizontal size={14} /> Faixas em foco</span>
            {!allBandsActive && <button type="button" onClick={onShowAllBands}>Mostrar todas</button>}
          </div>
          <div className="analysis-band-list">
            {ALL_ANALYSIS_BANDS.map((band) => {
              const active = state.activeBands.includes(band);
              return (
                <button
                  className={active ? "analysis-band--active" : ""}
                  type="button"
                  key={band}
                  aria-pressed={active}
                  onClick={() => onToggleBand(band)}
                >
                  <span className="analysis-band-swatch" style={{ backgroundColor: ELECTORATE_COLORS[band] }} />
                  <span className="analysis-band-copy">
                    <strong>Faixa {band + 1}</strong>
                    <small>{getElectionRangeLabel(model.metricId, model.thresholds, band)}</small>
                  </span>
                  <em>{model.bandCounts[band]}</em>
                </button>
              );
            })}
          </div>
        </section>
    </>
  );
}
