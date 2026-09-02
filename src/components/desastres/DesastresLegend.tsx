import type { AnalysisBand } from "../../types/analysis";
import type { DesastresMetric } from "../../types/desastres";
import type { DesastresLayerController } from "../../hooks/useDesastresLayer";
import { ELECTORATE_COLORS, MISSING_DATA_COLOR } from "../../utils/electorate";
import { ESTADO } from "../../config/campanha";
import { formatDesastresValue } from "../../utils/desastresLayer";

/**
 * Legenda flutuante da camada de desastres.
 *
 * Morava no mesmo arquivo dos controles, porque os dois liam o MESMO
 * controller e o recorte escolhido num não podia divergir das faixas
 * mostradas no outro. Essa razão continua de pé — o que mudou é que os
 * controles viraram janela de página inteira (`DesastresWindow`) e a legenda
 * não pode ir junto: ela vive ANCORADA NO MAPA, atrás da janela. Dividir o
 * arquivo com uma tela que cobre o mapa faria a legenda ser carregada por
 * quem só quer ver o mapa. O controller continua sendo o ponto único de
 * verdade dos dois.
 *
 * A faixa "Sem dados" continua fora do laço das cinco bandas e não é botão:
 * ela não filtra nada porque ausência não é faixa. Município sem registro é
 * ausência, e ausência não vira zero em lugar nenhum desta tela.
 */
export function DesastresLegend({ controller }: { controller: DesastresLayerController }) {
  return (
    <div className="desastres-legenda" aria-label="Faixas da camada de desastres">
      {([0, 1, 2, 3, 4] as AnalysisBand[]).map((band) => {
        const ativa = controller.activeBands.includes(band);
        return (
          <button
            key={band}
            type="button"
            className={
              ativa ? "desastres-legenda__faixa" : "desastres-legenda__faixa is-off"
            }
            aria-pressed={ativa}
            title="Clique para isolar ou ocultar a faixa"
            onClick={() => controller.toggleBand(band)}
          >
            <span
              className="desastres-legenda__cor"
              style={{ backgroundColor: ELECTORATE_COLORS[band] }}
              aria-hidden
            />
            <span>{bandLabel(controller.model.thresholds, band, controller.metric)}</span>
            <small>{controller.model.bandCounts[band]}</small>
          </button>
        );
      })}

      <div className="desastres-legenda__faixa desastres-legenda__faixa--ausente">
        <span
          className="desastres-legenda__cor"
          style={{ backgroundColor: MISSING_DATA_COLOR }}
          aria-hidden
        />
        <span>Sem dados</span>
        <small>{ESTADO.municipios - controller.model.items.size}</small>
      </div>
    </div>
  );
}

function bandLabel(thresholds: number[], band: AnalysisBand, metric: DesastresMetric) {
  const value = band === 0 ? thresholds[0] : band === 4 ? thresholds[3] : thresholds[band];
  return band === 4
    ? `Acima de ${formatDesastresValue(metric, value ?? 0)}`
    : `Até ${formatDesastresValue(metric, value ?? 0)}`;
}
