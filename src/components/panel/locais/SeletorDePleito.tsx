/**
 * Seletor do pleito da camada de locais.
 *
 * Cada medida tem sua lista de pleitos: índice e percentual da sigla leem os votos por
 * local do espectro; a da candidata lê a trajetória dela, só com os pleitos que ela
 * disputou. Misturar mostraria "sem dado" em eleição que ela nem disputou.
 */
import { School } from "lucide-react";
import type { PollingModel, PollingState } from "../../../types/pollingPlaces";
import type { SpectrumSourceContest } from "../../../types/spectrum";
import { formatInteger } from "../../../utils/electorate";
import { getSpectrumContestLabel } from "../../../utils/spectrum/index.ts";
import type { LeituraDaCamada } from "./leitura.ts";

export function SeletorDePleito({
  model,
  state,
  contests,
  leitura,
  onContestChange,
  onCandidateContest,
}: {
  model: PollingModel;
  state: PollingState;
  contests: SpectrumSourceContest[];
  leitura: LeituraDaCamada;
  onContestChange: (contestId: string) => void;
  onCandidateContest: (contestId: string) => void;
}) {
  if (leitura.isCandidate) {
    return (
      <label className="analysis-metric-control">
        <span>
          <School size={15} />
          Eleição da candidata
        </span>
        <select
          value={model.candidate?.contestId ?? ""}
          disabled={leitura.placesMissing || model.candidateOptions.length === 0}
          onChange={(event) => onCandidateContest(event.target.value)}
        >
          {model.candidateOptions.map((option) => (
            <option value={option.id} key={option.id}>
              {option.label} — {formatInteger(option.votes)} votos
            </option>
          ))}
        </select>
        <small>
          Só as eleições em que {leitura.candidateName || "a candidata"} teve voto
          com cadastro de locais publicado pelo TSE —{" "}
          {formatInteger(model.candidateOptions.length)}{" "}
          {model.candidateOptions.length === 1 ? "pleito" : "pleitos"}. É uma
          lista diferente da dos pleitos do espectro, porque é outra fonte.
        </small>
      </label>
    );
  }
  return (
    <label className="analysis-metric-control">
      <span>
        <School size={15} />
        Pleito analisado
      </span>
      <select
        value={state.contestId}
        disabled={leitura.placesMissing}
        onChange={(event) => onContestChange(event.target.value)}
      >
        {contests.map((contest) => (
          <option value={contest.id} key={contest.id}>
            {getSpectrumContestLabel(contest)}
          </option>
        ))}
      </select>
      <small>
        {leitura.isPartyShare
          ? `${model.officeName || "Pleito"} · votos apurados local a local, sigla a sigla.`
          : `Onda ${model.waveYear} do survey · mesmas notas de partido da camada de espectro.`}
      </small>
    </label>
  );
}
