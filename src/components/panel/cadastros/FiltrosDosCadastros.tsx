/**
 * Filtros da aba Cadastros: geografia, janela de tempo, origem e status.
 */
import { SlidersHorizontal } from "lucide-react";
import type { RegistrationWindow } from "../../../types/registrations";
import { REGISTRATION_SOURCES, REGISTRATION_SOURCE_LABELS, REGISTRATION_STATUSES, REGISTRATION_STATUS_LABELS, REGISTRATION_WINDOW_LABELS } from "../../../utils/registrations/index.ts";
import { filterButtonClass } from "./comum.ts";
import type { VisaoDosCadastros } from "../CampaignRegistrationsPanel.tsx";

export function FiltrosDosCadastros({ visao }: { visao: VisaoDosCadastros }) {
  const { model, state, onWindowChange, onGeographyChange, onToggleSource, onToggleStatus, geographyClusters, activeGeographyCluster, geographyFilterActive, geographyFilterEmpty } = visao;
  return (
    <>
        <section className="analysis-filter-section">
          <div className="analysis-section-heading"><span><SlidersHorizontal size={14} /> Filtros</span></div>
          <div className="registration-geography-grid">
            <label className="registration-window-control">
              <span>Município</span>
              <select
                value={state.municipalityId ?? ""}
                onChange={(event) =>
                  onGeographyChange(event.target.value || null)
                }
              >
                <option value="">Todo o estado</option>
                {model.availableMunicipalities.map((item) => (
                  <option value={item.municipalityId} key={item.municipalityId}>
                    {item.municipalityName} ({item.count})
                  </option>
                ))}
              </select>
            </label>
            <label className="registration-window-control">
              <span>Bairro / prefixo do CEP</span>
              <select
                value={
                  activeGeographyCluster?.id ??
                  (geographyFilterActive && (state.neighborhood || state.cepPrefix)
                    ? "__stale"
                    : "")
                }
                disabled={
                  !state.municipalityId ||
                  (geographyClusters.length === 0 && !geographyFilterActive)
                }
                onChange={(event) => {
                  const cluster = model.availableClusters.find(
                    (item) => item.id === event.target.value,
                  );
                  onGeographyChange(
                    state.municipalityId,
                    cluster?.neighborhood ?? null,
                    cluster?.cepPrefix ?? null,
                  );
                }}
              >
                <option value="">Todos os bairros/CEPs visíveis</option>
                {geographyFilterActive && !activeGeographyCluster && (
                  <option value="__stale">
                    {state.neighborhood ?? "Sem bairro"}
                    {state.cepPrefix ? ` · ${state.cepPrefix}-xxx` : ""} (
                    {model.filteredRecordCount})
                  </option>
                )}
                {geographyClusters.map((cluster) => (
                  <option value={cluster.id} key={cluster.id}>
                    {cluster.neighborhood} · {cluster.cepPrefix}-xxx ({cluster.count})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <small className="registration-geography-help">
            Só aparecem bairros/CEPs com pelo menos {model.privacyThreshold} cadastros no filtro atual.
          </small>
          {geographyFilterEmpty && (
            <p className="registration-empty-cluster" role="status">
              Nenhum cadastro para este recorte de bairro/CEP. Escolha outro
              bairro ou volte para "Todos os bairros/CEPs visíveis".
            </p>
          )}
          <label className="registration-window-control">
            <span>Período do cadastro</span>
            <select value={state.window} onChange={(event) => onWindowChange(event.target.value as RegistrationWindow)}>
              {Object.entries(REGISTRATION_WINDOW_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </label>
          <span className="registration-filter-label">Origem</span>
          <div className="registration-filter-grid">
            {REGISTRATION_SOURCES.map((item) => (
              <button type="button" key={item} className={filterButtonClass(state.sources.includes(item))} aria-pressed={state.sources.includes(item)} onClick={() => onToggleSource(item)}>{REGISTRATION_SOURCE_LABELS[item]}</button>
            ))}
          </div>
          <span className="registration-filter-label">Acompanhamento</span>
          <div className="registration-filter-grid">
            {REGISTRATION_STATUSES.map((item) => (
              <button type="button" key={item} className={filterButtonClass(state.statuses.includes(item))} aria-pressed={state.statuses.includes(item)} onClick={() => onToggleStatus(item)}>{REGISTRATION_STATUS_LABELS[item]}</button>
            ))}
          </div>
        </section>
    </>
  );
}
