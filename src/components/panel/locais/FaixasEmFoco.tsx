/** Faixas da camada de locais em foco: liga e desliga cada faixa no mapa e mostra quantas unidades caem nela. */
import { SlidersHorizontal } from "lucide-react";
import type { AnalysisBand } from "../../../types/analysis";
import type { PollingModel, PollingState } from "../../../types/pollingPlaces";
import { ALL_ANALYSIS_BANDS } from "../../../utils/analysis/index.ts";
import { getPollingBandLabel, getPollingRangeLabel } from "../../../utils/pollingPlaces/index.ts";
import type { LeituraDaCamada } from "./leitura.ts";

function legendaDaFaixa(model: PollingModel, leitura: LeituraDaCamada, band: AnalysisBand) {
  if (leitura.isCandidate) return model.candidateRate ? "votos dela por 1.000 eleitores" : "votos dela no local";
  if (leitura.isPartyShare) return "do voto apurado";
  return getPollingRangeLabel(model.metric, model.thresholds, band);
}

export function FaixasEmFoco({
  model,
  state,
  leitura,
  onToggleBand,
  onShowAllBands,
}: {
  model: PollingModel;
  state: PollingState;
  leitura: LeituraDaCamada;
  onToggleBand: (band: AnalysisBand) => void;
  onShowAllBands: () => void;
}) {
  return (
    <section className="analysis-filter-section">
      <div className="analysis-section-heading">
        <span>
          <SlidersHorizontal size={14} /> Faixas em foco
        </span>
        {!leitura.allBandsActive && (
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
              <span className="analysis-band-swatch" style={{ backgroundColor: leitura.bandColors[band] }} />
              <span className="analysis-band-copy">
                <strong>{getPollingBandLabel(model.metric, model.thresholds, band, leitura.labelOptions)}</strong>
                <small>{legendaDaFaixa(model, leitura, band)}</small>
              </span>
              <em>{model.bandCounts[band]}</em>
            </button>
          );
        })}
      </div>
    </section>
  );
}
