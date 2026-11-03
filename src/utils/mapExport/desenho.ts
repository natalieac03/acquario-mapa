/**
 * Desenho da exportação do mapa: renderiza tudo num canvas offscreen já dimensionado e
 * gera o PNG com nome descritivo. Polígonos usam preenchimento evenodd (anéis internos
 * viram furos, como no GeoJSON). exportMapAsPng resolve false quando o canvas ou o blob
 * não puderam ser criados.
 */
import { MISSING_DATA_COLOR } from "../electorate.ts";
import { FOOTER_HEIGHT, LABEL_COLOR, LEGEND_ROW_HEIGHT, MAP_EXPORT_BACKGROUND, MUTED_TEXT_COLOR, STROKE_COLOR, SUBTITLE_COLOR, TITLE_COLOR, computeExportLayout, computeShapeBounds, createEquirectangularProjection, type MapExportData, type MapExportFeatureStyle, type MapExportLayout, type MapExportPoint, type MapExportShape } from "./geometria.ts";

function drawShapes(
  context: CanvasRenderingContext2D,
  shapes: MapExportShape[],
  styleById: Map<string, MapExportFeatureStyle>,
  projecao: { project: (point: MapExportPoint) => { x: number; y: number }; offsetY: number },
) {
  const { project, offsetY } = projecao;
  for (const shape of shapes) {
    const style = styleById.get(shape.id);
    const path = new Path2D();
    for (const ring of shape.rings) {
      if (ring.length < 3) continue;
      ring.forEach((point, position) => {
        const projected = project(point);
        if (position === 0) path.moveTo(projected.x, projected.y + offsetY);
        else path.lineTo(projected.x, projected.y + offsetY);
      });
      path.closePath();
    }
    context.globalAlpha = style ? (style.muted ? 0.22 : 0.92) : 0.92;
    context.fillStyle = style?.fillColor ?? MISSING_DATA_COLOR;
    context.fill(path, "evenodd");
    context.globalAlpha = 1;
    context.strokeStyle = STROKE_COLOR;
    context.lineWidth = 1.4;
    context.stroke(path);
  }
}

function drawChrome(
  context: CanvasRenderingContext2D,
  data: MapExportData,
  layout: MapExportLayout,
) {
  const { width, padding } = layout;
  context.fillStyle = MAP_EXPORT_BACKGROUND;
  context.fillRect(0, 0, width, layout.totalHeight);

  context.textBaseline = "alphabetic";
  context.fillStyle = TITLE_COLOR;
  context.font = "600 54px system-ui, sans-serif";
  context.fillText(data.title, padding, padding + 42);
  context.fillStyle = SUBTITLE_COLOR;
  context.font = "400 32px system-ui, sans-serif";
  context.fillText(data.subtitle, padding, padding + 96);

  const legendTop = layout.headerHeight + layout.mapHeight;
  const columnWidth = (width - 2 * padding) / layout.legendColumns;
  data.legend.forEach((entry, position) => {
    const column = position % layout.legendColumns;
    const row = Math.floor(position / layout.legendColumns);
    const x = padding + column * columnWidth;
    const y = legendTop + row * LEGEND_ROW_HEIGHT;
    context.fillStyle = entry.color;
    context.fillRect(x, y, 36, 36);
    context.strokeStyle = STROKE_COLOR;
    context.lineWidth = 2;
    context.strokeRect(x, y, 36, 36);
    context.fillStyle = LABEL_COLOR;
    context.font = "400 27px system-ui, sans-serif";
    context.fillText(`${entry.label} (${entry.count})`, x + 52, y + 28);
  });

  context.fillStyle = MUTED_TEXT_COLOR;
  context.font = "400 24px system-ui, sans-serif";
  context.fillText(
    data.attribution,
    padding,
    layout.totalHeight - FOOTER_HEIGHT / 2,
  );
}

export function renderMapExportCanvas(
  shapes: MapExportShape[],
  data: MapExportData,
): HTMLCanvasElement | null {
  const bounds = computeShapeBounds(shapes);
  if (!bounds || typeof document === "undefined") return null;
  const layout = computeExportLayout(bounds, data.legend.length);
  const canvas = document.createElement("canvas");
  canvas.width = layout.width;
  canvas.height = layout.totalHeight;
  const context = canvas.getContext("2d");
  if (!context) return null;
  drawChrome(context, data, layout);
  const project = createEquirectangularProjection(
    bounds,
    layout.width,
    layout.mapHeight,
    layout.padding / 2,
  );
  drawShapes(context, shapes, data.styleById, { project, offsetY: layout.headerHeight });
  return canvas;
}

export function exportMapAsPng(
  shapes: MapExportShape[],
  data: MapExportData,
): Promise<boolean> {
  const canvas = renderMapExportCanvas(shapes, data);
  if (!canvas) return Promise.resolve(false);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(false);
        return;
      }
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = data.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      resolve(true);
    }, "image/png");
  });
}
