/**
 * Ranking de municípios da candidata no pleito em detalhe (some em pleito de uma
 * cidade só), com a métrica e a exportação.
 */
import { Download, ListOrdered } from "lucide-react";
import { CANDIDATE_RANKING_METRICS, formatRankingValue } from "../../../utils/candidate";
import type { VisaoDaCandidata } from "../CandidatePanel.tsx";

export function RankingDaCandidata({ visao }: { visao: VisaoDaCandidata }) {
  const { onMetricChange, metricId, exportMessage, ranking, metric, eleitoradoPendente, maxRankingValue, escopo, handleExport } = visao;
  return (
    <>
        {!escopo && (
        <section className="analysis-ranking-section" aria-label="Ranking de municípios">
          <div className="analysis-ranking-header">
            <div>
              <span>
                <ListOrdered size={13} /> Ranking de municípios
              </span>
              <small>{metric.description}</small>
            </div>
          </div>

          <div
            className="candidate-metric-tabs"
            role="group"
            aria-label="Métrica do ranking"
          >
            {CANDIDATE_RANKING_METRICS.map((item) => {
              const disabled = item.requiresElectorate && eleitoradoPendente;
              return (
                <button
                  type="button"
                  key={item.id}
                  className={
                    metricId === item.id ? "candidate-metric--active" : ""
                  }
                  aria-pressed={metricId === item.id}
                  disabled={disabled}
                  title={
                    disabled
                      ? "Eleitorado ainda não gerado — rode bash gerar_dados.sh"
                      : item.description
                  }
                  onClick={() => onMetricChange(item.id)}
                >
                  {item.shortLabel}
                </button>
              );
            })}
          </div>
          {eleitoradoPendente && (
            <p className="candidate-metric-note">
              “Votos por 1.000 eleitores” precisa do snapshot do eleitorado
              (electorate.json), ainda pendente. Rode{" "}
              <code>bash gerar_dados.sh</code> para habilitar.
            </p>
          )}

          <div className="candidate-ranking-list">
            {ranking.map((row, index) => (
              <div className="candidate-ranking-row" key={row.ibgeCode}>
                <span className="analysis-rank-number">#{index + 1}</span>
                <span className="analysis-rank-main">
                  <span>
                    <strong>{row.nome}</strong>
                    <em>{formatRankingValue(metricId, row.value)}</em>
                  </span>
                  <span className="candidate-rank-track" aria-hidden="true">
                    <span
                      style={{
                        width: `${
                          maxRankingValue > 0
                            ? Math.max(2, (row.value / maxRankingValue) * 100)
                            : 0
                        }%`,
                      }}
                    />
                  </span>
                </span>
              </div>
            ))}
            {ranking.length === 0 && (
              <p className="candidate-metric-note">
                Nenhum município tem denominador para esta métrica neste pleito.
              </p>
            )}
          </div>

          <button
            className="candidate-export-button"
            type="button"
            onClick={handleExport}
            disabled={ranking.length === 0}
          >
            <Download size={15} /> Baixar ranking em CSV
          </button>
          <div className="sr-only" role="status" aria-live="polite">
            {exportMessage}
          </div>
        </section>
        )}
    </>
  );
}
