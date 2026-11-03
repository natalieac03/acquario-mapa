/** Seletor do indicador que o mapa do espectro pinta; trocar de indicador recolhe o ranking. */
import { SlidersHorizontal } from "lucide-react";
import { SPECTRUM_METRICS } from "../../../utils/spectrum/index.ts";
import type { SpectrumMetricId } from "../../../types/spectrum";
import type { VisaoDoEspectro } from "./visao.ts";

export function SeletorDeIndicador({ visao }: { visao: VisaoDoEspectro }) {
  const { state, onMetricChange, setShowAllRanking, metric } = visao;
  return (
    <>
        <label className="analysis-metric-control">
          <span>
            <SlidersHorizontal size={15} />
            Indicador do mapa
          </span>
          <select
            value={state.metricId}
            onChange={(event) => {
              onMetricChange(event.target.value as SpectrumMetricId);
              setShowAllRanking(false);
            }}
          >
            {SPECTRUM_METRICS.map((item) => (
              <option value={item.id} key={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          {metric && <small>{metric.description}</small>}
        </label>
    </>
  );
}
