/**
 * Link para a fonte e o ano de referência do indicador da aba Análise.
 */
import { ExternalLink } from "lucide-react";
import type { VisaoDaAnalise } from "../AnalysisPanel.tsx";

export function FonteDaAnalise({ visao }: { visao: VisaoDaAnalise }) {
  const { model } = visao;
  return (
    <>
        <a
          className="analysis-source"
          href={model.metric.sourceUrl}
          target="_blank"
          rel="noreferrer"
        >
          <span>
            {model.metric.sourceLabel} · indicador {model.metric.sourceIndicatorId}
          </span>
          <strong>Ano {model.metric.referenceYear}</strong>
          <ExternalLink size={13} />
        </a>
    </>
  );
}
