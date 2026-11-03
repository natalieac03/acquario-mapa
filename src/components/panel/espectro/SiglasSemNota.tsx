/** Votos fora do índice: siglas votadas sem nota no registro, numa lista que começa recolhida. */
import { TriangleAlert } from "lucide-react";
import { formatInteger, formatPercent } from "../../../utils/electorate";
import { INITIAL_UNSCORED_SIZE } from "./visao.ts";
import type { VisaoDoEspectro } from "./visao.ts";

export function SiglasSemNota({ visao }: { visao: VisaoDoEspectro }) {
  const { model, showAllUnscored, setShowAllUnscored, visibleUnscored, unscoredVotes } = visao;
  return (
    <>
        {model.unscoredParties.length > 0 && (
          <section className="insight-section" aria-label="Votos fora do índice">
            <div className="section-heading-inline">
              <TriangleAlert size={14} />
              <strong>Votos fora do índice</strong>
            </div>
            <small className="registration-metric-help">
              {formatInteger(unscoredVotes)} dos{" "}
              {formatInteger(model.stateTotalVotes)} votos do pleito foram para{" "}
              {model.unscoredParties.length}{" "}
              {model.unscoredParties.length === 1 ? "sigla" : "siglas"} sem nota na
              onda {model.wave.year} — a cobertura do índice fica em{" "}
              {formatPercent(model.stateCoveragePct)}. Esses votos ficam fora do
              numerador e do denominador, nunca contados como zero.
            </small>
            <div className="insight-list">
              {visibleUnscored.map((party) => (
                <div key={party.code}>
                  <span>{party.code}</span>
                  <strong>
                    {formatInteger(party.votes)} votos ·{" "}
                    {formatPercent(party.stateSharePct)}
                  </strong>
                </div>
              ))}
            </div>
            {model.unscoredParties.length > INITIAL_UNSCORED_SIZE && (
              <button
                className="analysis-ranking-toggle"
                type="button"
                onClick={() => setShowAllUnscored((current) => !current)}
              >
                {showAllUnscored
                  ? `Mostrar somente as ${INITIAL_UNSCORED_SIZE} primeiras`
                  : `Ver as ${model.unscoredParties.length} siglas`}
              </button>
            )}
          </section>
        )}
    </>
  );
}
