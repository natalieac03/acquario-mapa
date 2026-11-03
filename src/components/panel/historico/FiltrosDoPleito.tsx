/** Filtros do pleito do histórico: ano, cargo e turno. */
import type { VisaoDoHistorico } from "../ElectionHistoryPanel.tsx";

export function FiltrosDoPleito({ visao }: { visao: VisaoDoHistorico }) {
  const { model, years, offices, selectContest } = visao;
  return (
    <>
        <div className="election-contest-grid" aria-label="Filtros do pleito">
          <label>
            <span>Ano</span>
            <select
              value={model.contest.electionYear}
              onChange={(event) =>
                selectContest(Number(event.target.value), model.contest.officeName, model.contest.round)
              }
            >
              {years.map((year) => <option key={year}>{year}</option>)}
            </select>
          </label>
          <label>
            <span>Cargo</span>
            <select
              value={model.contest.officeName}
              onChange={(event) =>
                selectContest(model.contest.electionYear, event.target.value, model.contest.round)
              }
            >
              {offices.map((office) => <option key={office}>{office}</option>)}
            </select>
          </label>
          <label>
            <span>Turno</span>
            <select
              value={model.contest.round}
              onChange={(event) =>
                selectContest(model.contest.electionYear, model.contest.officeName, Number(event.target.value))
              }
            >
              {[1, 2].map((round) => <option value={round} key={round}>{round}º</option>)}
            </select>
          </label>
        </div>
    </>
  );
}
