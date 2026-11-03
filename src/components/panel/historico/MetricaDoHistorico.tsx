/** Métrica do mapa do histórico (participação, votos, evolução) e, na evolução, a série de comparação. */
import { GitCompareArrows, Vote } from "lucide-react";
import { ELECTION_METRICS } from "../../../utils/elections/index.ts";
import { candidateLabel, contestLabel } from "./comum.ts";
import type { VisaoDoHistorico } from "../ElectionHistoryPanel.tsx";

export function MetricaDoHistorico({ visao }: { visao: VisaoDoHistorico }) {
  const { model, state, onMetricChange, onComparisonContestChange, onComparisonCandidateChange, comparableContests, comparisonMissing } = visao;
  return (
    <>
        <div className="election-metric-tabs" role="group" aria-label="Métrica do mapa">
          {ELECTION_METRICS.map((metric) => (
            <button
              type="button"
              key={metric.id}
              className={state.metricId === metric.id ? "election-metric--active" : ""}
              aria-pressed={state.metricId === metric.id}
              onClick={() => onMetricChange(metric.id)}
              title={metric.description}
            >
              {metric.id === "share" ? "%" : metric.id === "votes" ? <Vote size={13} /> : <GitCompareArrows size={13} />}
              {metric.id === "share" ? "Participação" : metric.id === "votes" ? "Votos" : "Evolução"}
            </button>
          ))}
        </div>

        {state.metricId === "swing" && (
          <section className="election-comparison-box" aria-label="Série de comparação">
            <div><GitCompareArrows size={14} /><strong>Comparar com</strong></div>
            <select
              value={model.comparisonContest.id}
              onChange={(event) => onComparisonContestChange(event.target.value)}
            >
              {comparableContests.map((contest) => (
                <option value={contest.id} key={contest.id}>
                  {contestLabel(contest.electionYear, contest.officeName, contest.round)}
                </option>
              ))}
            </select>
            <select
              value={model.comparisonCandidate?.id ?? ""}
              onChange={(event) => onComparisonCandidateChange(event.target.value)}
            >
              {!model.comparisonCandidate && (
                <option value="" disabled>
                  Escolha uma candidatura
                </option>
              )}
              {model.comparisonContest.candidates.map((candidate) => (
                <option value={candidate.id} key={candidate.id}>
                  {candidateLabel(candidate.number, candidate.ballotName, candidate.party)}
                </option>
              ))}
            </select>
            {comparisonMissing ? (
              <small role="status">
                Sem candidatura equivalente no pleito comparado. O mapa mostra a
                participação nos votos válidos até você escolher uma candidatura.
              </small>
            ) : (
              <small>
                O mapa mostra participação atual menos participação comparada, em pontos percentuais.
              </small>
            )}
          </section>
        )}
    </>
  );
}
