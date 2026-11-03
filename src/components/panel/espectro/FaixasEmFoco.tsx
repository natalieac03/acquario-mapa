/** Faixas do espectro em foco: liga e desliga cada faixa no mapa e mostra quantos municípios caem nela. */
import { SlidersHorizontal } from "lucide-react";
import { ALL_ANALYSIS_BANDS } from "../../../utils/analysis/index.ts";
import { getSpectrumBandLabel, getSpectrumRangeLabel, getSpectrumShiftBandLabel } from "../../../utils/spectrum/index.ts";
import type { VisaoDoEspectro } from "./visao.ts";

export function FaixasEmFoco({ visao }: { visao: VisaoDoEspectro }) {
  const { model, state, onToggleBand, onShowAllBands, allBandsActive, metricColors } = visao;
  return (
    <>
        <section className="analysis-filter-section">
          <div className="analysis-section-heading">
            <span>
              <SlidersHorizontal size={14} /> Faixas em foco
            </span>
            {!allBandsActive && (
              <button type="button" onClick={onShowAllBands}>
                Mostrar todas
              </button>
            )}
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
                  <span
                    className="analysis-band-swatch"
                    style={{ backgroundColor: metricColors[band] }}
                  />
                  <span className="analysis-band-copy">
                    <strong>
                      {model.metricId === "index"
                        ? getSpectrumBandLabel(band)
                        : model.metricId === "shift"
                          ? getSpectrumShiftBandLabel(band)
                          : `Faixa ${band + 1}`}
                    </strong>
                    <small>
                      {getSpectrumRangeLabel(model.metricId, model.thresholds, band)}
                    </small>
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
