/**
 * Seletor da métrica de cadastros que pinta o mapa; trocar volta o ranking ao início.
 */
import { Users } from "lucide-react";
import { REGISTRATION_METRICS } from "../../../utils/registrations/index.ts";
import type { VisaoDosCadastros } from "../CampaignRegistrationsPanel.tsx";

export function MetricaDoMapa({ visao }: { visao: VisaoDosCadastros }) {
  const { model, state, onMetricChange, setShowAllRanking } = visao;
  return (
    <>
        <div className="registration-metric-tabs" role="group" aria-label="Métrica do mapa">
          {REGISTRATION_METRICS.map((metric) => (
            <button
              type="button"
              key={metric.id}
              className={state.metricId === metric.id ? "registration-metric--active" : ""}
              onClick={() => {
                onMetricChange(metric.id);
                setShowAllRanking(false);
              }}
              title={metric.description}
            >
              {metric.id === "rate" ? "10k" : metric.id === "recent" ? "30d" : <Users size={13} />}
              {metric.shortLabel}
            </button>
          ))}
        </div>
        <small className="registration-metric-help">{model.metricDescription}</small>
    </>
  );
}
