/** Unidade do mapa da camada de locais (local ou bairro) e o município em foco. */
import { Building2 } from "lucide-react";
import type { PollingModel, PollingState, PollingViewMode } from "../../../types/pollingPlaces";
import { formatInteger } from "../../../utils/electorate";
import { POLLING_VIEW_MODES } from "../../../utils/pollingPlaces/index.ts";
import type { LeituraDaCamada } from "./leitura.ts";

export function SeletorDeUnidade({
  model,
  state,
  leitura,
  selectedMunicipalityId,
  onViewMode,
  onMunicipality,
}: {
  model: PollingModel;
  state: PollingState;
  leitura: LeituraDaCamada;
  selectedMunicipalityId: string | null;
  onViewMode: (viewMode: PollingViewMode) => void;
  onMunicipality: (municipalityId: string | null) => void;
}) {
  const viewMode = POLLING_VIEW_MODES.find((item) => item.id === model.viewMode);
  return (
    <>
      <div className="registration-filter-grid" role="group" aria-label="Unidade do mapa">
        {POLLING_VIEW_MODES.map((option) => (
          <button
            type="button"
            key={option.id}
            className={model.viewMode === option.id ? "registration-filter--active" : ""}
            aria-pressed={model.viewMode === option.id}
            disabled={leitura.placesMissing}
            onClick={() => onViewMode(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <small className="registration-metric-help">
        {viewMode?.description}
        {model.viewMode === "neighborhoods" &&
          " Não existe malha de bairros no projeto: a bolha do bairro é a agregação dos locais, posicionada no centroide deles, e não um polígono de bairro."}
      </small>

      <label className="analysis-metric-control">
        <span>
          <Building2 size={15} />
          Município em foco
        </span>
        <select
          value={state.municipalityId ?? ""}
          disabled={leitura.placesMissing}
          onChange={(event) => onMunicipality(event.target.value || null)}
        >
          <option value="">Todos os municípios com dados</option>
          {model.availableMunicipalities.map((municipality) => (
            <option value={municipality.ibgeCode} key={municipality.ibgeCode}>
              {municipality.name} ({formatInteger(municipality.placeCount)})
            </option>
          ))}
        </select>
        <small>
          {selectedMunicipalityId && selectedMunicipalityId !== state.municipalityId
            ? "Clique em um município no mapa para filtrar por ele."
            : `Recorte atual: ${leitura.scopeName}.`}
        </small>
      </label>
    </>
  );
}
