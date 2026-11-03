/** Alternância entre faixas absolutas (cortes fixos, comparáveis entre pleitos) e quintis do recorte. */
import type { SpectrumBandMode } from "../../../types/spectrum";
import type { VisaoDoEspectro } from "./visao.ts";

export function ModoDasFaixas({ visao }: { visao: VisaoDoEspectro }) {
  const { model, onBandModeChange } = visao;
  return (
    <>
        <div
          className="registration-filter-grid spectrum-band-mode"
          role="group"
          aria-label="Modo das faixas do mapa"
        >
          {(
            [
              { id: "absolute", label: "Faixas absolutas" },
              { id: "quantile", label: "Quintis do recorte" },
            ] as Array<{ id: SpectrumBandMode; label: string }>
          ).map((option) => (
            <button
              type="button"
              key={option.id}
              className={
                model.bandMode === option.id ? "registration-filter--active" : ""
              }
              aria-pressed={model.bandMode === option.id}
              onClick={() => onBandModeChange(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <small className="registration-metric-help">
          {model.bandMode === "absolute"
            ? model.metricId === "shift"
              ? "Cortes fixos e simétricos em torno de zero (±0,25 e ±1 ponto): a faixa central lê como estabilidade."
              : "Cortes fixos, ancorados nos limiares de bloco do registro de partidos: comparáveis entre pleitos."
            : "Cortes por quintis dos municípios com valor neste recorte: sempre 5 grupos de tamanho parecido."}
        </small>
    </>
  );
}
