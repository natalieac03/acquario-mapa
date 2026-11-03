/**
 * Maiores grupos de cadastros (bairro/CEP) visíveis ou do município em foco; clicar filtra.
 */
import { MapPinned } from "lucide-react";
import type { VisaoDosCadastros } from "../CampaignRegistrationsPanel.tsx";

export function AgrupamentosDosCadastros({ visao }: { visao: VisaoDosCadastros }) {
  const { model, onGeographyChange, onSelect, focusedMunicipalityId, selectedClusters } = visao;
  return (
    <>
        <section className="registration-clusters">
          <div className="analysis-section-heading">
            <span><MapPinned size={14} /> {focusedMunicipalityId ? "Bairros/CEPs do município" : "Maiores grupos visíveis"}</span>
          </div>
          {selectedClusters.length > 0 ? (
            <div className="registration-cluster-list">
              {selectedClusters.map((cluster) => (
                <button type="button" key={cluster.id} onClick={() => {
                  onGeographyChange(cluster.municipalityId, cluster.neighborhood, cluster.cepPrefix);
                  onSelect(cluster.municipalityId);
                }}>
                  <span><strong>{cluster.neighborhood}</strong><small>{cluster.municipalityName} · CEP {cluster.cepPrefix}-xxx</small></span>
                  <em>{cluster.count}</em>
                </button>
              ))}
            </div>
          ) : (
            <p className="registration-empty-cluster">Nenhum grupo atingiu o mínimo de privacidade neste recorte.</p>
          )}
          {model.suppressedClusterCount > 0 && <small>{model.suppressedClusterCount} grupos pequenos estão ocultos.</small>}
          {model.suppressedMunicipalityCount > 0 && (
            <small>
              {model.suppressedMunicipalityCount} município(s) com menos de{" "}
              {model.privacyThreshold} cadastros têm a contagem oculta por privacidade.
            </small>
          )}
        </section>
    </>
  );
}
