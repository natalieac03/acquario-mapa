/** Seletor do candidato que o mapa do histórico pinta; trocar recolhe o ranking. */
import { Vote } from "lucide-react";
import { candidateLabel } from "./comum.ts";
import type { VisaoDoHistorico } from "../ElectionHistoryPanel.tsx";

export function CandidaturaEmFoco({ visao }: { visao: VisaoDoHistorico }) {
  const { model, onCandidateChange, setShowAllRanking } = visao;
  return (
    <>
        <label className="analysis-metric-control election-candidate-control">
          <span><Vote size={15} /> Candidato exibido no mapa</span>
          <select
            value={model.candidate.id}
            onChange={(event) => {
              onCandidateChange(event.target.value);
              setShowAllRanking(false);
            }}
          >
            {model.contest.candidates.map((candidate) => (
              <option value={candidate.id} key={candidate.id}>
                {candidateLabel(candidate.number, candidate.ballotName, candidate.party)}
              </option>
            ))}
          </select>
          <small>{model.candidate.fullName}</small>
        </label>
    </>
  );
}
