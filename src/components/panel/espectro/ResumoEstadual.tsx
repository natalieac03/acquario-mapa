/** Resumo estadual do espectro: índice do estado, cobertura do índice e municípios sem índice. */
import { ESTADO } from "../../../config/estado.ts";
import { formatDecimal, formatInteger, formatPercent } from "../../../utils/electorate";
import { describeSpectrumIndex, describeSpectrumShift, formatSpectrumValue, getSpectrumContestLabel } from "../../../utils/spectrum/index.ts";
import type { VisaoDoEspectro } from "./visao.ts";

export function ResumoEstadual({ visao }: { visao: VisaoDoEspectro }) {
  const { registry, model, shiftActive, contestLabel, comparisonLabel } = visao;
  return (
    <>
        <section className="analysis-summary" aria-label="Resumo estadual">
          <div>
            <span>Índice {ESTADO.de}</span>
            <strong>
              {model.stateIndex === null
                ? "Sem índice"
                : formatDecimal(model.stateIndex)}
            </strong>
            <small>escala de 0 a 10</small>
          </div>
          <div>
            <span>Cobertura do índice</span>
            <strong>{formatPercent(model.stateCoveragePct)}</strong>
            <small>
              {formatInteger(model.stateScoredVotes)} de{" "}
              {formatInteger(model.stateTotalVotes)} votos em partidos com nota
            </small>
          </div>
          <div>
            <span>Municípios sem índice</span>
            <strong>{formatInteger(model.missingMunicipalityCount)}</strong>
            <small>de {formatInteger(model.allItems.length)} {ESTADO.em}</small>
          </div>
        </section>

        {model.stateIndex !== null && (
          <p className="analysis-note">
            No resultado de {getSpectrumContestLabel(model.contest)}, o eleitorado
            {ESTADO.de} {describeSpectrumIndex(model.stateIndex, registry)}.
          </p>
        )}

        {shiftActive && (
          <section
            className="analysis-summary"
            aria-label="Resumo estadual do deslocamento"
          >
            <div>
              <span>Deslocamento {ESTADO.de}</span>
              <strong>
                {model.stateShift === null
                  ? "Sem deslocamento"
                  : formatSpectrumValue("shift", model.stateShift)}
              </strong>
              <small>pontos na escala 0–10</small>
            </div>
            <div>
              <span>Índice comparado</span>
              <strong>
                {model.stateComparisonIndex === null
                  ? "Sem índice"
                  : formatDecimal(model.stateComparisonIndex)}
              </strong>
              <small>{comparisonLabel}</small>
            </div>
            <div>
              <span>Sem deslocamento</span>
              <strong>{formatInteger(model.missingMunicipalityCount)}</strong>
              <small>municípios sem índice em um dos dois pleitos</small>
            </div>
          </section>
        )}

        {shiftActive && model.stateShift !== null && (
          <p className="analysis-note">
            No agregado, o eleitorado {ESTADO.de}{" "}
            {describeSpectrumShift(model.stateShift, comparisonLabel, contestLabel)}.
          </p>
        )}
    </>
  );
}
