/** Seção do perfil socioeconômico do IBGE do município aberto. */
import { Building2 } from "lucide-react";
import { formatAnalysisMetricValue } from "../../../utils/analysis/index.ts";
import { formatSourceRetrievalDate } from "../../../utils/socioeconomic";
import { GradeSocioeconomica } from "./GradeSocioeconomica.tsx";
import type { VisaoDoPerfil } from "../OverviewPanel.tsx";

export function PerfilSocioeconomico({ visao }: { visao: VisaoDoPerfil }) {
  const { socioeconomicMetadata, metrics } = visao;
  return (
    <>
        <section className="socioeconomic-section" aria-label="Perfil socioeconômico do IBGE">
          <div className="socioeconomic-heading">
            <div>
              <Building2 size={16} />
              <strong>Perfil socioeconômico</strong>
            </div>
            <span>IBGE</span>
          </div>

          <div className="socioeconomic-primary">
            <span>População estimada · 2025</span>
            <strong>
              {formatAnalysisMetricValue(
                "populationEstimate",
                metrics.socioeconomic.populationEstimate,
              )}
            </strong>
            <small>
              Censo 2022: {formatAnalysisMetricValue(
                "censusPopulation",
                metrics.socioeconomic.censusPopulation,
              )}
            </small>
          </div>

          <GradeSocioeconomica visao={visao} />
          {metrics.age && (
            <p className="comparison-note">
              Penetração eleitoral compara o eleitorado de 2026 com a população
              16+ do Censo 2022; acima de 100% indica eleitores com título no
              município morando fora dele.
            </p>
          )}

          <div className="socioeconomic-historical">
            <span>Renda per capita até 1/2 salário mínimo · referência histórica 2010</span>
            <strong>
              {formatAnalysisMetricValue(
                "lowIncomePopulation",
                metrics.socioeconomic.lowIncomePopulation,
              )}
            </strong>
          </div>

          <a
            className="socioeconomic-source-link"
            href={socioeconomicMetadata.sourceUrl}
            target="_blank"
            rel="noreferrer"
          >
            Fonte: {socioeconomicMetadata.source} · consulta em{" "}
            {formatSourceRetrievalDate(socioeconomicMetadata.retrievedAtUtc)}
          </a>
        </section>
    </>
  );
}
