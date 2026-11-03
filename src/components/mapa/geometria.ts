/**
 * Geometria da malha municipal no Google Maps: código da feature, limites,
 * enquadramento compensando o painel lateral, ponto em polígono e anéis para
 * o export em PNG. Funções puras sobre a API do Maps.
 *
 * - Centralizar é na área visível, não no meio do elemento (que fica sob o
 *   painel, medido na tela): desloca metade da diferença entre as margens,
 *   em pixels do zoom atual, o mesmo cálculo de clampZoomKeepingFocus.
 * - Ao limitar o zoom, o offset do fitBounds para padding assimétrico some:
 *   recentraliza com panTo e panBy, movendo o mapa no sentido oposto ao da área
 *   visível: dx = (right - left) / 2, dy = (bottom - top) / 2.
 * - Os anéis do export saem do map.data já carregado, uma vez: a malha nunca é
 *   baixada de novo para exportar.
 */
import type { MapExportShape } from "../../utils/mapExport/index.ts";

export function getFeatureCode(feature: google.maps.Data.Feature) {
  return String(
    feature.getProperty("codigo") ??
      feature.getProperty("codarea") ??
      feature.getId() ??
      "",
  );
}

export function getFeatureBounds(feature: google.maps.Data.Feature) {
  const bounds = new google.maps.LatLngBounds();
  feature
    .getGeometry()
    ?.forEachLatLng((position) => bounds.extend(position));
  return bounds;
}

function margemDoPainel() {
  const painel = document.querySelector<HTMLElement>('aside[aria-label="Painel territorial"]');
  const caixa = painel?.getBoundingClientRect();
  if (!caixa || caixa.width === 0) return 48;
  return Math.max(48, window.innerWidth - caixa.left + 24);
}

export function getMapPadding() {
  const largo = window.innerWidth >= 760;
  return {
    top: largo ? 96 : 126,
    right: largo ? margemDoPainel() : 24,
    bottom: 48,
    left: 48,
  };
}

export function centerInVisibleArea(
  map: google.maps.Map,
  position: google.maps.LatLng | google.maps.LatLngLiteral,
  zoom?: number,
) {
  map.panTo(position);
  if (zoom !== undefined) map.setZoom(zoom);
  const padding = getMapPadding();
  map.panBy(
    (padding.right - padding.left) / 2,
    (padding.bottom - padding.top) / 2,
  );
}

export function clampZoomKeepingFocus(
  map: google.maps.Map,
  focus: google.maps.LatLng,
  maxZoom: number,
) {
  google.maps.event.addListenerOnce(map, "idle", () => {
    const zoom = map.getZoom();
    if (!zoom || zoom <= maxZoom) return;
    map.setZoom(maxZoom);
    const padding = getMapPadding();
    map.panTo(focus);
    map.panBy(
      (padding.right - padding.left) / 2,
      (padding.bottom - padding.top) / 2,
    );
  });
}

export function pointOnSegment(
  point: google.maps.LatLngLiteral,
  start: google.maps.LatLng,
  end: google.maps.LatLng,
) {
  const cross =
    (point.lat - start.lat()) * (end.lng() - start.lng()) -
    (point.lng - start.lng()) * (end.lat() - start.lat());
  if (Math.abs(cross) > 1e-9) return false;

  const dot =
    (point.lng - start.lng()) * (end.lng() - start.lng()) +
    (point.lat - start.lat()) * (end.lat() - start.lat());
  if (dot < 0) return false;

  const squaredLength =
    (end.lng() - start.lng()) ** 2 + (end.lat() - start.lat()) ** 2;
  return dot <= squaredLength;
}

export function pointInRing(
  point: google.maps.LatLngLiteral,
  ring: google.maps.Data.LinearRing,
) {
  const vertices = ring.getArray();
  if (vertices.length < 3) return false;

  let inside = false;

  for (
    let currentIndex = 0, previousIndex = vertices.length - 1;
    currentIndex < vertices.length;
    previousIndex = currentIndex++
  ) {
    const current = vertices[currentIndex];
    const previous = vertices[previousIndex];

    if (pointOnSegment(point, previous, current)) return true;

    const intersects =
      current.lat() > point.lat !== previous.lat() > point.lat &&
      point.lng <
        ((previous.lng() - current.lng()) *
          (point.lat - current.lat())) /
          (previous.lat() - current.lat()) +
          current.lng();

    if (intersects) inside = !inside;
  }

  return inside;
}

export function pointInPolygon(
  point: google.maps.LatLngLiteral,
  polygon: google.maps.Data.Polygon,
) {
  const rings = polygon.getArray();
  if (rings.length === 0 || !pointInRing(point, rings[0])) return false;

  return !rings.slice(1).some((ring) => pointInRing(point, ring));
}

export function geometryContainsPoint(
  geometry: google.maps.Data.Geometry,
  point: google.maps.LatLngLiteral,
): boolean {
  if (geometry.getType() === "Polygon") {
    return pointInPolygon(point, geometry as google.maps.Data.Polygon);
  }

  if (geometry.getType() === "MultiPolygon") {
    return (geometry as google.maps.Data.MultiPolygon)
      .getArray()
      .some((polygon) => pointInPolygon(point, polygon));
  }

  if (geometry.getType() === "GeometryCollection") {
    return (geometry as google.maps.Data.GeometryCollection)
      .getArray()
      .some((item) => geometryContainsPoint(item, point));
  }

  return false;
}

export function extractPolygonRings(polygon: google.maps.Data.Polygon) {
  return polygon.getArray().map((ring) =>
    ring.getArray().map((position) => ({
      lat: position.lat(),
      lng: position.lng(),
    })),
  );
}

export function extractGeometryRings(
  geometry: google.maps.Data.Geometry,
): Array<Array<{ lat: number; lng: number }>> {
  const type = geometry.getType();
  if (type === "Polygon") {
    return extractPolygonRings(geometry as google.maps.Data.Polygon);
  }
  if (type === "MultiPolygon") {
    return (geometry as google.maps.Data.MultiPolygon)
      .getArray()
      .flatMap((polygon) => extractPolygonRings(polygon));
  }
  if (type === "GeometryCollection") {
    return (geometry as google.maps.Data.GeometryCollection)
      .getArray()
      .flatMap((item) => extractGeometryRings(item));
  }
  return [];
}

export function extractExportShapes(
  features: google.maps.Data.Feature[],
): MapExportShape[] {
  return features
    .map((feature) => {
      const geometry = feature.getGeometry();
      return {
        id: getFeatureCode(feature),
        rings: geometry ? extractGeometryRings(geometry) : [],
      };
    })
    .filter((shape) => shape.rings.length > 0);
}
