/**
 * Quadro de métricas lado a lado dos municípios comparados, agrupadas por fonte.
 */
import { ESTADO } from "../../../config/estado.ts";
import { GitCompareArrows } from "lucide-react";
import { formatAnalysisMetricValue } from "../../../utils/analysis/index.ts";
import { formatInteger, formatPercent, percentage } from "../../../utils/electorate";
import { ComparisonMetric } from "./comum.tsx";
import type { VisaoDaComparacao } from "../ComparisonPanel.tsx";

export function QuadroComparativo({ visao }: { visao: VisaoDaComparacao }) {
  const { municipalities } = visao;
  return (
    <>
            {municipalities.length === 1 ? (
              <div className="comparison-add-more">
                <GitCompareArrows size={18} />
                <span>Adicione pelo menos mais um município para comparar.</span>
              </div>
            ) : (
              <div className="comparison-metrics">
                <h3 className="comparison-group-title">TSE · Eleitorado 2026</h3>
                <ComparisonMetric
                  label="Eleitorado total"
                  municipalities={municipalities}
                  getValue={(municipality) => municipality.electorate}
                  formatValue={(value) =>
                    value === null ? "Sem dado" : formatInteger(value)
                  }
                />
                <ComparisonMetric
                  label={`Participação no eleitorado ${ESTADO.de}`}
                  municipalities={municipalities}
                  getValue={(municipality) => municipality.stateSharePct}
                  formatValue={(value) =>
                    value === null ? "Sem dado" : formatPercent(value)
                  }
                />
                <ComparisonMetric
                  label="Cadastro com biometria"
                  municipalities={municipalities}
                  getValue={(municipality) => municipality.biometricsPct}
                  formatValue={(value) =>
                    value === null ? "Sem dado" : formatPercent(value)
                  }
                />
                <ComparisonMetric
                  label="Deficiência cadastrada"
                  municipalities={municipalities}
                  getValue={(municipality) =>
                    percentage(
                      municipality.registeredDisability,
                      municipality.electorate,
                    )
                  }
                  formatValue={(value) =>
                    value === null ? "Sem dado" : formatPercent(value)
                  }
                />
                <ComparisonMetric
                  label="Zonas eleitorais"
                  municipalities={municipalities}
                  getValue={(municipality) => municipality.zoneCount}
                  formatValue={(value) =>
                    value === null ? "Sem dado" : formatInteger(value)
                  }
                />
                <h3 className="comparison-group-title">IBGE · Perfil socioeconômico</h3>
                <ComparisonMetric
                  label="População estimada · 2025"
                  municipalities={municipalities}
                  getValue={(municipality) =>
                    municipality.socioeconomic.populationEstimate
                  }
                  formatValue={(value) =>
                    formatAnalysisMetricValue("populationEstimate", value)
                  }
                />
                <ComparisonMetric
                  label="Densidade demográfica · 2022"
                  municipalities={municipalities}
                  getValue={(municipality) =>
                    municipality.socioeconomic.populationDensity
                  }
                  formatValue={(value) =>
                    formatAnalysisMetricValue("populationDensity", value)
                  }
                />
                <ComparisonMetric
                  label="PIB per capita · 2023"
                  municipalities={municipalities}
                  getValue={(municipality) => municipality.socioeconomic.gdpPerCapita}
                  formatValue={(value) =>
                    formatAnalysisMetricValue("gdpPerCapita", value)
                  }
                />
                <ComparisonMetric
                  label="Escolarização de 6 a 14 anos · 2022"
                  municipalities={municipalities}
                  getValue={(municipality) =>
                    municipality.socioeconomic.schoolAttendance
                  }
                  formatValue={(value) =>
                    formatAnalysisMetricValue("schoolAttendance", value)
                  }
                />
                <ComparisonMetric
                  label="População ocupada · 2022"
                  municipalities={municipalities}
                  getValue={(municipality) =>
                    municipality.socioeconomic.occupiedPopulation
                  }
                  formatValue={(value) =>
                    formatAnalysisMetricValue("occupiedPopulation", value)
                  }
                />
                <ComparisonMetric
                  label="Salário formal médio · 2024"
                  municipalities={municipalities}
                  getValue={(municipality) =>
                    municipality.socioeconomic.formalAverageSalary
                  }
                  formatValue={(value) =>
                    formatAnalysisMetricValue("formalAverageSalary", value)
                  }
                />
              </div>
            )}
    </>
  );
}
