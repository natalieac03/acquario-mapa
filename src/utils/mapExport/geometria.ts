/**
 * Geometria da exportação do mapa coroplético como PNG.
 * - Nunca capturar os tiles do Google (viola os termos de uso e "suja" o canvas): o mapa
 *   é desenhado em canvas offscreen a partir das geometrias já carregadas em `map.data`.
 * - Município é lista de anéis de coordenadas (furos inclusos); a feature leva o valor
 *   formatado da métrica e `muted` para a faixa fora do foco (esmaecida, como no app).
 * - Projeção equiretangular corrigida por cos(latitude média) do recorte (distorção
 *   desprezível na extensão de um estado); geometria em letterbox, centralizada na área
 *   útil, y cresce para o sul.
 * - Layout: cabeçalho, mapa com altura proporcional ao bounding box (já corrigido pelo
 *   cosseno), grade da legenda e rodapé de fonte.
 */
export type MapExportPoint = { lat: number; lng: number };

export type MapExportShape = { id: string; rings: MapExportPoint[][] };

export type MapExportFeatureStyle = {
  fillColor: string;
  valueLabel: string;
  name: string;
  muted: boolean;
};

export type MapExportLegendEntry = {
  color: string;
  label: string;
  count: number;
};

export type MapExportBounds = {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
};

export type MapExportData = {
  styleById: Map<string, MapExportFeatureStyle>;
  title: string;
  subtitle: string;
  legend: MapExportLegendEntry[];
  attribution: string;
  filename: string;
};

export const MAP_EXPORT_WIDTH = 2000;

export const MAP_EXPORT_BACKGROUND = "#ffffff";

export const MAP_EXPORT_ATTRIBUTION =
  "Elaborado com dados públicos TSE/IBGE · Malha: IBGE";

const EXPORT_PADDING = 64;

const HEADER_HEIGHT = 168;

const LEGEND_COLUMNS = 2;

export const LEGEND_ROW_HEIGHT = 56;

export const FOOTER_HEIGHT = 72;

export const STROKE_COLOR = "#ffffff";

export const TITLE_COLOR = "#201b1a";

export const SUBTITLE_COLOR = "#554e4c";

export const LABEL_COLOR = "#201b1a";

export const MUTED_TEXT_COLOR = "#6e6560";

export function computeShapeBounds(
  shapes: MapExportShape[],
): MapExportBounds | null {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const shape of shapes) {
    for (const ring of shape.rings) {
      for (const point of ring) {
        if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) continue;
        if (point.lat < minLat) minLat = point.lat;
        if (point.lat > maxLat) maxLat = point.lat;
        if (point.lng < minLng) minLng = point.lng;
        if (point.lng > maxLng) maxLng = point.lng;
      }
    }
  }
  if (!Number.isFinite(minLat) || !Number.isFinite(minLng)) return null;
  return { minLat, maxLat, minLng, maxLng };
}

export function createEquirectangularProjection(
  bounds: MapExportBounds,
  width: number,
  height: number,
  padding = 0,
): (point: MapExportPoint) => { x: number; y: number } {
  const midLat = (bounds.minLat + bounds.maxLat) / 2;
  const cosine = Math.cos((midLat * Math.PI) / 180);
  const spanX = Math.max((bounds.maxLng - bounds.minLng) * cosine, 1e-12);
  const spanY = Math.max(bounds.maxLat - bounds.minLat, 1e-12);
  const innerWidth = Math.max(width - 2 * padding, 1);
  const innerHeight = Math.max(height - 2 * padding, 1);
  const scale = Math.min(innerWidth / spanX, innerHeight / spanY);
  const offsetX = padding + (innerWidth - spanX * scale) / 2;
  const offsetY = padding + (innerHeight - spanY * scale) / 2;
  return (point) => ({
    x: offsetX + (point.lng - bounds.minLng) * cosine * scale,
    y: offsetY + (bounds.maxLat - point.lat) * scale,
  });
}

export type MapExportLayout = {
  width: number;
  padding: number;
  headerHeight: number;
  mapHeight: number;
  legendColumns: number;
  legendRows: number;
  legendHeight: number;
  footerHeight: number;
  totalHeight: number;
};

export function computeExportLayout(
  bounds: MapExportBounds,
  legendCount: number,
  width = MAP_EXPORT_WIDTH,
): MapExportLayout {
  const midLat = (bounds.minLat + bounds.maxLat) / 2;
  const cosine = Math.cos((midLat * Math.PI) / 180);
  const spanX = Math.max((bounds.maxLng - bounds.minLng) * cosine, 1e-12);
  const spanY = Math.max(bounds.maxLat - bounds.minLat, 1e-12);
  const innerWidth = width - 2 * EXPORT_PADDING;
  const rawMapHeight = Math.round((innerWidth * spanY) / spanX);
  const mapHeight = Math.min(Math.max(rawMapHeight, 400), 2600) + EXPORT_PADDING;
  const legendRows = Math.ceil(Math.max(legendCount, 0) / LEGEND_COLUMNS);
  const legendHeight = legendRows * LEGEND_ROW_HEIGHT + EXPORT_PADDING / 2;
  return {
    width,
    padding: EXPORT_PADDING,
    headerHeight: HEADER_HEIGHT,
    mapHeight,
    legendColumns: LEGEND_COLUMNS,
    legendRows,
    legendHeight,
    footerHeight: FOOTER_HEIGHT,
    totalHeight: HEADER_HEIGHT + mapHeight + legendHeight + FOOTER_HEIGHT,
  };
}
