/** Participação de cada bloco (esquerda, centro, direita) no estado, com os limiares de bloco do registro de partidos. */
import { Scale } from "lucide-react";
import { ESTADO } from "../../../config/estado.ts";
import { formatDecimal, formatPercent } from "../../../utils/electorate";
import { SPECTRUM_BLOCKS, SPECTRUM_BLOCK_LABELS } from "../../../utils/spectrum/index.ts";
import type { VisaoDoEspectro } from "./visao.ts";

export function BlocosDoEstado({ visao }: { visao: VisaoDoEspectro }) {
  const { registry, model } = visao;
  return (
    <>
        <section className="insight-section" aria-label={`Blocos ${ESTADO.em}`}>
          <div className="section-heading-inline">
            <Scale size={14} />
            <strong>Participação dos blocos {ESTADO.em}</strong>
          </div>
          <div className="insight-list">
            {SPECTRUM_BLOCKS.map((block) => (
              <div key={block}>
                <span>{SPECTRUM_BLOCK_LABELS[block]}</span>
                <strong>{formatPercent(model.stateBlockSharePct[block])}</strong>
              </div>
            ))}
          </div>
          <small className="registration-metric-help">
            Percentuais sobre os votos com nota. Blocos definidos pelos limiares do
            registro: até {formatDecimal(registry.metadata.blockThresholds.leftMaximum)}{" "}
            é esquerda, a partir de{" "}
            {formatDecimal(registry.metadata.blockThresholds.rightMinimum)} é
            direita.
          </small>
        </section>
    </>
  );
}
