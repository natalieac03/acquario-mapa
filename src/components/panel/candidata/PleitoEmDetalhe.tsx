/**
 * Seletor do pleito em detalhe da aba da candidata.
 */
import { Vote } from "lucide-react";
import type { VisaoDaCandidata } from "../CandidatePanel.tsx";

export function PleitoEmDetalhe({ visao }: { visao: VisaoDaCandidata }) {
  const { onContestChange, contest, trajectory } = visao;
  return (
    <>
        <label className="analysis-metric-control candidate-contest-control">
          <span>
            <Vote size={15} /> Pleito em detalhe
          </span>
          <select
            value={contest.id}
            onChange={(event) => onContestChange(event.target.value)}
          >
            {trajectory.map((point) => (
              <option value={point.id} key={point.id}>
                {point.electionYear} · {point.officeName}
                {point.round > 1 ? ` · ${point.round}º turno` : ""}
                {point.resultadoLabel ? ` · ${point.resultadoLabel}` : ""}
              </option>
            ))}
          </select>
          <small>
            {contest.candidatura.nomeUrna} · {contest.candidatura.partido}{" "}
            {contest.candidatura.numero}
          </small>
        </label>
    </>
  );
}
