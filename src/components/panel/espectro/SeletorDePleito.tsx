/** Seletor do pleito analisado no espectro; trocar de pleito recolhe o ranking e as siglas sem nota. */
import { Scale } from "lucide-react";
import { formatInteger } from "../../../utils/electorate";
import { getSpectrumContestLabel } from "../../../utils/spectrum/index.ts";
import type { VisaoDoEspectro } from "./visao.ts";

export function SeletorDePleito({ visao }: { visao: VisaoDoEspectro }) {
  const { contests, model, onContestChange, setShowAllRanking, setShowAllUnscored } = visao;
  return (
    <>
        <label className="analysis-metric-control">
          <span>
            <Scale size={15} />
            Pleito analisado
          </span>
          <select
            value={model.contest.id}
            onChange={(event) => {
              onContestChange(event.target.value);
              setShowAllRanking(false);
              setShowAllUnscored(false);
            }}
          >
            {contests.map((contest) => (
              <option value={contest.id} key={contest.id}>
                {getSpectrumContestLabel(contest)}
              </option>
            ))}
          </select>
          <small>
            Onda {model.wave.year} do survey ·{" "}
            {formatInteger(model.wave.respondents)} respondentes ·{" "}
            {model.wave.institution}
          </small>
        </label>
    </>
  );
}
