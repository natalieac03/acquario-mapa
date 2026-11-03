/**
 * Marcadores do mapa: bolhas dos locais de votação e clusters agregados de
 * cadastros (nunca cadastro individual). Os dois são memoizados para que hover
 * de município e re-render do painel não reconstruam centenas de marcadores.
 * O hover da bolha é estado local: ao trocar de camada o componente desmonta e
 * o tooltip não fica órfão.
 */
import { AdvancedMarker } from "@vis.gl/react-google-maps";
import { memo, useState, type MutableRefObject } from "react";
import type { PollingModel } from "../../types/pollingPlaces";
import type { RegistrationModel } from "../../types/registrations";
import type { SelectionSource } from "../../types/workspace";
import { formatPollingValue } from "../../utils/pollingPlaces/index.ts";
import { opcoesDeRotuloDosLocais, rotuloDaMetricaDosLocais } from "./rotulosDosLocais";

type FocarFeature = (
  feature: google.maps.Data.Feature,
  source: SelectionSource,
  position?: google.maps.LatLngLiteral,
) => void;

export const PollingBubbles = memo(function PollingBubbles({
  pollingModel,
  featureByCodeRef,
  focusFeature,
  setMunicipalityId,
}: {
  pollingModel: PollingModel;
  featureByCodeRef: MutableRefObject<Map<string, google.maps.Data.Feature>>;
  focusFeature: FocarFeature;
  setMunicipalityId: (id: string | null) => void;
}) {
  const [hoveredPollingId, setHoveredPollingId] = useState<string | null>(null);
  const pollingLabelOptions = opcoesDeRotuloDosLocais(pollingModel);
  const pollingMetricLabel = rotuloDaMetricaDosLocais(pollingModel);
  const hoveredBubble = hoveredPollingId
    ? pollingModel.bubbles.find((bubble) => bubble.id === hoveredPollingId) ?? null
    : null;

  return (
    <>
      {pollingModel.bubbles.map((bubble) => (
        <AdvancedMarker
          key={bubble.id}
          position={{ lat: bubble.latitude, lng: bubble.longitude }}
          title={`${bubble.name} — ${pollingMetricLabel} ${formatPollingValue(pollingModel.metric, bubble.value, { ...pollingLabelOptions, inScope: bubble.candidateInScope })} · ${bubble.electorate} eleitores`}
          zIndex={bubble.focused ? 9 : 6}
        >
          <button
            className={`polling-map-bubble ${bubble.focused ? "" : "polling-map-bubble--muted"}`}
            type="button"
            style={{
              width: `${bubble.radius * 2}px`,
              height: `${bubble.radius * 2}px`,
              backgroundColor: bubble.color,
            }}
            aria-label={`${bubble.name}, ${bubble.municipalityName}: ${pollingMetricLabel} ${formatPollingValue(pollingModel.metric, bubble.value, { ...pollingLabelOptions, inScope: bubble.candidateInScope })}, ${bubble.electorate} eleitores`}
            onMouseEnter={() => setHoveredPollingId(bubble.id)}
            onMouseLeave={() =>
              setHoveredPollingId((current) => (current === bubble.id ? null : current))
            }
            onFocus={() => setHoveredPollingId(bubble.id)}
            onBlur={() =>
              setHoveredPollingId((current) => (current === bubble.id ? null : current))
            }
            onClick={(event) => {
              event.stopPropagation();
              const feature = featureByCodeRef.current.get(bubble.ibgeCode);
              if (!feature) return;
              setMunicipalityId(bubble.ibgeCode);
              focusFeature(feature, "polling", {
                lat: bubble.latitude,
                lng: bubble.longitude,
              });
            }}
          />
        </AdvancedMarker>
      ))}

      {hoveredBubble && (
        <div className="municipality-tooltip polling-tooltip" aria-live="polite">
          <strong>{hoveredBubble.name}</strong>
          <span>
            {pollingMetricLabel}{" "}
            {formatPollingValue(pollingModel.metric, hoveredBubble.value, {
              ...pollingLabelOptions,
              inScope: hoveredBubble.candidateInScope,
            })}{" "}
            · {hoveredBubble.electorate.toLocaleString("pt-BR")} eleitores
            {pollingModel.metric === "indice"
              ? ` · cobertura ${hoveredBubble.coveragePct.toFixed(1)}%`
              : ""}
          </span>
          <span>
            {hoveredBubble.kind === "neighborhood"
              ? `${hoveredBubble.neighborhood}, ${hoveredBubble.municipalityName} · ${hoveredBubble.placeCount} locais agregados (não é polígono de bairro)`
              : `${hoveredBubble.neighborhood}, ${hoveredBubble.municipalityName}`}
          </span>
        </div>
      )}
    </>
  );
});

export const RegistrationClusters = memo(function RegistrationClusters({
  clusters,
  featureByCodeRef,
  focusFeature,
  setGeography,
}: {
  clusters: RegistrationModel["clusters"];
  featureByCodeRef: MutableRefObject<Map<string, google.maps.Data.Feature>>;
  focusFeature: FocarFeature;
  setGeography: (
    municipalityId: string | null,
    neighborhood?: string | null,
    cepPrefix?: string | null,
  ) => void;
}) {
  return (
    <>
      {clusters.map((cluster) => (
        <AdvancedMarker
          key={cluster.id}
          position={{ lat: cluster.latitude, lng: cluster.longitude }}
          title={`${cluster.neighborhood}, ${cluster.municipalityName}: ${cluster.count} cadastros agregados`}
          zIndex={8 + cluster.count}
        >
          <button
            className="registration-map-cluster"
            type="button"
            aria-label={`${cluster.count} cadastros agregados em ${cluster.neighborhood}, ${cluster.municipalityName}`}
            onClick={(event) => {
              event.stopPropagation();
              const feature = featureByCodeRef.current.get(cluster.municipalityId);
              if (feature) {
                setGeography(cluster.municipalityId, cluster.neighborhood, cluster.cepPrefix);
                focusFeature(feature, "registration", {
                  lat: cluster.latitude,
                  lng: cluster.longitude,
                });
              }
            }}
          >
            {cluster.count}
          </button>
        </AdvancedMarker>
      ))}
    </>
  );
});
