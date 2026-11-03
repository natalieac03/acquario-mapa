/**
 * Seletor do indicador que pinta o mapa na aba Análise; trocar volta o ranking ao início.
 */
import { BarChart3 } from "lucide-react";
import type { AnalysisMetricId } from "../../../types/analysis";
import { ELECTORAL_ANALYSIS_METRICS, SOCIOECONOMIC_ANALYSIS_METRICS } from "../../../utils/analysis/index.ts";
import type { VisaoDaAnalise } from "../AnalysisPanel.tsx";

export function MetricaDaAnalise({ visao }: { visao: VisaoDaAnalise }) {
  const { model, state, onMetricChange, setShowAllRanking } = visao;
  return (
    <>
        <label className="analysis-metric-control">
          <span>
            <BarChart3 size={15} />
            Indicador do mapa
          </span>
          <select
            value={state.metricId}
            onChange={(event) => {
              onMetricChange(event.target.value as AnalysisMetricId);
              setShowAllRanking(false);
            }}
          >
            <optgroup label="TSE · Eleitorado 2026">
              {ELECTORAL_ANALYSIS_METRICS.map((metric) => (
                <option value={metric.id} key={metric.id}>
                  {metric.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="IBGE · População e socioeconomia">
              {SOCIOECONOMIC_ANALYSIS_METRICS.map((metric) => (
                <option value={metric.id} key={metric.id}>
                  {metric.label} ({metric.referenceYear})
                </option>
              ))}
            </optgroup>
          </select>
          <small>{model.metric.description}</small>
        </label>
    </>
  );
}
