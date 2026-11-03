/**
 * Totais do recorte da aba Análise (municípios e eleitorado em foco).
 */
import { ESTADO } from "../../../config/estado.ts";
import { formatAnalysisMetricValue } from "../../../utils/analysis/index.ts";
import { formatInteger, formatPercent } from "../../../utils/electorate";
import type { VisaoDaAnalise } from "../AnalysisPanel.tsx";

export function ResumoDaAnalise({ visao }: { visao: VisaoDaAnalise }) {
  const { model, state, municipalityCount } = visao;
  return (
    <>
        <section className="analysis-summary" aria-label="Resumo do recorte">
          <div>
            <span>Municípios em foco</span>
            <strong>
              {formatInteger(model.filteredItems.length)} / {model.allItems.length}
            </strong>
          </div>
          <div>
            <span>Eleitorado reunido</span>
            <strong>{formatInteger(model.focusedElectorate)}</strong>
            <small>{formatPercent(model.focusedElectoratePct)} {ESTADO.de}</small>
          </div>
          <div>
            <span>Mediana estadual</span>
            <strong>
              {formatAnalysisMetricValue(state.metricId, model.median)}
            </strong>
          </div>
        </section>

        {model.missingMunicipalityCount > 0 && (
          <p className="analysis-missing-note" role="note">
            {model.missingMunicipalityCount} de {municipalityCount} municípios não
            possuem valor oficial para este indicador e aparecem em cinza.
          </p>
        )}
    </>
  );
}
