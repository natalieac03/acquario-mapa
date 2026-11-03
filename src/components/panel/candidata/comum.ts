/**
 * Dataset e geometria do gráfico de trajetória da candidata.
 *
 * - CHART_* e PLOT_* são o viewBox lógico; o SVG escala com o painel.
 * - columnPath desenha a coluna com topo arredondado (4px) e base reta.
 */
import { candidateDataset } from "../../../data";
export const dataset = candidateDataset;

export const CHART_W = 340;

export const CHART_H = 200;

export const PLOT_LEFT = 40;

export const PLOT_RIGHT = 6;

export const PLOT_TOP = 18;

export const PLOT_BOTTOM = 40;

export function columnPath(x: number, y: number, width: number, height: number) {
  const r = Math.min(4, height, width / 2);
  const base = y + height;
  return [
    `M ${x} ${base}`,
    `L ${x} ${y + r}`,
    `Q ${x} ${y} ${x + r} ${y}`,
    `L ${x + width - r} ${y}`,
    `Q ${x + width} ${y} ${x + width} ${y + r}`,
    `L ${x + width} ${base}`,
    "Z",
  ].join(" ");
}
