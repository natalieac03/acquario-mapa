/** Grade dos indicadores socioeconômicos do IBGE do município aberto. */
import { BookOpenCheck, BriefcaseBusiness, Building2, CircleDollarSign, PersonStanding, School, UsersRound, Vote } from "lucide-react";
import { formatAnalysisMetricValue, getAnalysisMetricValue } from "../../../utils/analysis/index.ts";
import type { VisaoDoPerfil } from "../OverviewPanel.tsx";

export function GradeSocioeconomica({ visao }: { visao: VisaoDoPerfil }) {
  const { metrics } = visao;
  return (
    <>
          <div className="socioeconomic-grid">
            <div>
              <UsersRound size={15} />
              <span>Densidade · 2022</span>
              <strong>
                {formatAnalysisMetricValue(
                  "populationDensity",
                  metrics.socioeconomic.populationDensity,
                )}
              </strong>
            </div>
            <div>
              <CircleDollarSign size={15} />
              <span>PIB per capita · 2023</span>
              <strong>
                {formatAnalysisMetricValue(
                  "gdpPerCapita",
                  metrics.socioeconomic.gdpPerCapita,
                )}
              </strong>
            </div>
            <div>
              <School size={15} />
              <span>Escolarização 6–14 · 2022</span>
              <strong>
                {formatAnalysisMetricValue(
                  "schoolAttendance",
                  metrics.socioeconomic.schoolAttendance,
                )}
              </strong>
            </div>
            <div>
              <BriefcaseBusiness size={15} />
              <span>População ocupada · 2022</span>
              <strong>
                {formatAnalysisMetricValue(
                  "occupiedPopulation",
                  metrics.socioeconomic.occupiedPopulation,
                )}
              </strong>
            </div>
            <div>
              <PersonStanding size={15} />
              <span>Salário formal · 2024</span>
              <strong>
                {formatAnalysisMetricValue(
                  "formalAverageSalary",
                  metrics.socioeconomic.formalAverageSalary,
                )}
              </strong>
            </div>
            <div>
              <Building2 size={15} />
              <span>Saneamento adequado · 2022</span>
              <strong>
                {formatAnalysisMetricValue(
                  "adequateSanitation",
                  metrics.socioeconomic.adequateSanitation,
                )}
              </strong>
            </div>
            {metrics.literacy && (
              <div>
                <BookOpenCheck size={15} />
                <span>Alfabetização 15+ · Censo 2022</span>
                <strong>
                  {formatAnalysisMetricValue(
                    "literacyRate15Plus",
                    getAnalysisMetricValue(metrics, "literacyRate15Plus"),
                  )}
                </strong>
              </div>
            )}
            {metrics.age && (
              <>
                <div>
                  <UsersRound size={15} />
                  <span>População 16+ (2022)</span>
                  <strong>
                    {formatAnalysisMetricValue(
                      "population16Plus",
                      metrics.age.population16Plus,
                    )}
                  </strong>
                </div>
                <div>
                  <Vote size={15} />
                  <span>Penetração eleitoral</span>
                  <strong>
                    {formatAnalysisMetricValue(
                      "electoralPenetration",
                      getAnalysisMetricValue(metrics, "electoralPenetration"),
                    )}
                  </strong>
                </div>
              </>
            )}
          </div>

    </>
  );
}
