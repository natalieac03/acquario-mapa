/**
 * Cartão do município selecionado no espectro: índice, posição, blocos e deslocamento.
 * Sem índice (ou sem deslocamento) o município fica fora do ranking e das faixas, nunca contado como zero.
 */
import { MapPin } from "lucide-react";
import { ESTADO } from "../../../config/estado.ts";
import { formatDecimal, formatInteger, formatPercent } from "../../../utils/electorate";
import { describeSpectrumIndex, describeSpectrumShift, getSpectrumContestLabel } from "../../../utils/spectrum/index.ts";
import type { VisaoDoEspectro } from "./visao.ts";

export function MunicipioSelecionado({ visao }: { visao: VisaoDoEspectro }) {
  const { registry, model, selectedItem, shiftActive, contestLabel, comparisonLabel } = visao;
  return (
    <>
        {selectedItem && (
          <section
            className="election-selected-card"
            aria-label="Espectro do município selecionado"
          >
            <div>
              <MapPin size={15} />
              <span>Município selecionado</span>
            </div>
            <strong>{selectedItem.municipality.name}</strong>
            {selectedItem.index === null ? (
              <small>
                Nenhum voto deste município caiu em partido com nota na onda{" "}
                {model.wave.year}. O município fica sem índice, fora do ranking e
                das faixas — nunca contado como zero.
              </small>
            ) : (
              <>
                <small>
                  No resultado de {getSpectrumContestLabel(model.contest)}, o
                  eleitorado deste município{" "}
                  {describeSpectrumIndex(selectedItem.index, registry)}.
                </small>
                <dl>
                  <div>
                    <dt>Índice</dt>
                    <dd>{formatDecimal(selectedItem.index)}</dd>
                  </div>
                  <div>
                    <dt>Posição {ESTADO.em}</dt>
                    <dd>{selectedItem.rank > 0 ? `#${selectedItem.rank}` : "—"}</dd>
                  </div>
                  <div>
                    <dt>Esquerda</dt>
                    <dd>{formatPercent(selectedItem.blockSharePct.left)}</dd>
                  </div>
                  <div>
                    <dt>Centro</dt>
                    <dd>{formatPercent(selectedItem.blockSharePct.center)}</dd>
                  </div>
                  <div>
                    <dt>Direita</dt>
                    <dd>{formatPercent(selectedItem.blockSharePct.right)}</dd>
                  </div>
                  <div>
                    <dt>Cobertura</dt>
                    <dd>{formatPercent(selectedItem.coveragePct)}</dd>
                  </div>
                </dl>
                {shiftActive && selectedItem.shift !== null && (
                  <small>
                    Este município{" "}
                    {describeSpectrumShift(
                      selectedItem.shift,
                      comparisonLabel,
                      contestLabel,
                    )}
                    {selectedItem.comparisonIndex === null
                      ? ""
                      : ` (índice ${formatDecimal(selectedItem.comparisonIndex)} → ${formatDecimal(selectedItem.index ?? 0)})`}
                    .
                  </small>
                )}
                {shiftActive && selectedItem.shift === null && (
                  <small>
                    Sem deslocamento calculável: o município não tem índice em um
                    dos dois pleitos comparados — ele fica cinza no mapa, fora do
                    ranking e das faixas, nunca contado como zero.
                  </small>
                )}
                <small>
                  Posição em ordem decrescente de {model.metricShortLabel}, entre
                  os{" "}
                  {formatInteger(
                    model.allItems.length - model.missingMunicipalityCount,
                  )}{" "}
                  municípios com valor neste pleito.
                </small>
              </>
            )}
          </section>
        )}
    </>
  );
}
