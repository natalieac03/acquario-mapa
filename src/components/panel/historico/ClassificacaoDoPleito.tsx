/** Resultado estadual do pleito: candidatos por posição (os 5 primeiros, expansível); clicar põe o candidato no mapa. */
import { Trophy } from "lucide-react";
import { formatInteger, formatPercent } from "../../../utils/electorate";
import type { VisaoDoHistorico } from "../ElectionHistoryPanel.tsx";

export function ClassificacaoDoPleito({ visao }: { visao: VisaoDoHistorico }) {
  const { model, onCandidateChange, showAllCandidates, setShowAllCandidates, visibleCandidates } = visao;
  return (
    <>
        <section className="election-standings">
          <div className="analysis-section-heading">
            <span><Trophy size={14} /> Resultado estadual</span>
            <small>{formatInteger(model.contest.stateValidVotes)} válidos</small>
          </div>
          <div className="election-standings-list">
            {visibleCandidates.map((candidate) => (
              <button
                type="button"
                key={candidate.id}
                className={candidate.id === model.candidate.id ? "election-standing--active" : ""}
                onClick={() => onCandidateChange(candidate.id)}
              >
                <span>#{candidate.stateRank}</span>
                <strong>{candidate.ballotName}<small>{candidate.number} · {candidate.party}</small></strong>
                <em>{formatPercent(candidate.stateSharePct)}<small>{formatInteger(candidate.stateVotes)}</small></em>
              </button>
            ))}
          </div>
          {model.contest.candidates.length > 5 && (
            <button className="analysis-ranking-toggle" type="button" onClick={() => setShowAllCandidates((current) => !current)}>
              {showAllCandidates ? "Mostrar os 5 primeiros" : `Ver os ${model.contest.candidates.length} candidatos`}
            </button>
          )}
        </section>
    </>
  );
}
