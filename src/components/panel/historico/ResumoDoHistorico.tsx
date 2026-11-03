/** Resumo estadual da série do histórico e o cartão do município selecionado. */
import { ESTADO } from "../../../config/estado.ts";
import { MapPin } from "lucide-react";
import { formatElectionMetricValue } from "../../../utils/elections/index.ts";
import { formatInteger, formatPercent } from "../../../utils/electorate";
import type { VisaoDoHistorico } from "../ElectionHistoryPanel.tsx";

export function ResumoDoHistorico({ visao }: { visao: VisaoDoHistorico }) {
  const { model, selectedItem } = visao;
  return (
    <>
        <section className="analysis-summary election-summary" aria-label="Resumo da série">
          <div>
            <span>Votos {ESTADO.em}</span>
            <strong>{formatInteger(model.stateVotes)}</strong>
            <small>{formatPercent(model.stateSharePct)} dos válidos</small>
          </div>
          <div>
            <span>Liderou em</span>
            <strong>{model.municipalitiesWon}</strong>
            <small>de 246 municípios</small>
          </div>
          <div>
            <span>{model.metricId === "swing" ? "Diferença estadual" : "Melhor participação"}</span>
            <strong>
              {model.metricId === "swing"
                ? formatElectionMetricValue("swing", model.stateSharePct - model.comparisonStateSharePct)
                : formatPercent(model.bestMunicipality.sharePct)}
            </strong>
            <small>{model.metricId === "swing" ? "pontos percentuais" : model.bestMunicipality.municipality.name}</small>
          </div>
        </section>

        {selectedItem && (
          <section className="election-selected-card" aria-label="Resultado do município selecionado">
            <div>
              <MapPin size={15} />
              <span>Município selecionado</span>
            </div>
            <strong>{selectedItem.municipality.name}</strong>
            <dl>
              <div><dt>Votos</dt><dd>{formatInteger(selectedItem.votes)}</dd></div>
              <div><dt>Participação</dt><dd>{formatPercent(selectedItem.sharePct)}</dd></div>
              <div><dt>Posição</dt><dd>#{selectedItem.rank}</dd></div>
              <div><dt>Liderou</dt><dd>{selectedItem.winner ? "Sim" : "Não"}</dd></div>
            </dl>
            {model.metricId === "swing" && (
              <small>
                Comparação: {formatPercent(selectedItem.comparisonSharePct)} · diferença {formatElectionMetricValue("swing", selectedItem.sharePct - selectedItem.comparisonSharePct)}
              </small>
            )}
          </section>
        )}
    </>
  );
}
