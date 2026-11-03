/**
 * Filtro das faixas em foco na aba Cadastros.
 */
import { MapPinned } from "lucide-react";
import { ALL_ANALYSIS_BANDS } from "../../../utils/analysis/index.ts";
import { ELECTORATE_COLORS } from "../../../utils/electorate";
import { getRegistrationRangeLabel } from "../../../utils/registrations/index.ts";
import type { VisaoDosCadastros } from "../CampaignRegistrationsPanel.tsx";

export function FaixasDosCadastros({ visao }: { visao: VisaoDosCadastros }) {
  const { model, state, onToggleBand, onShowAllBands, allBandsActive } = visao;
  return (
    <>
        <section className="analysis-filter-section">
          <div className="analysis-section-heading">
            <span><MapPinned size={14} /> Faixas em foco</span>
            {!allBandsActive && <button type="button" onClick={onShowAllBands}>Mostrar todas</button>}
          </div>
          <div className="analysis-band-list">
            {ALL_ANALYSIS_BANDS.map((band) => {
              const active = state.activeBands.includes(band);
              return (
                <button type="button" key={band} className={active ? "analysis-band--active" : ""} aria-pressed={active} onClick={() => onToggleBand(band)}>
                  <span className="analysis-band-swatch" style={{ backgroundColor: ELECTORATE_COLORS[band] }} />
                  <span className="analysis-band-copy"><strong>Faixa {band + 1}</strong><small>{getRegistrationRangeLabel(state.metricId, model.thresholds, band)}</small></span>
                  <em>{model.bandCounts[band]}</em>
                </button>
              );
            })}
          </div>
        </section>
    </>
  );
}
