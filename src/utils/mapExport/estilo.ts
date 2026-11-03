/**
 * Estilo por faixa na exportação do mapa: valor nulo fica no cinza de "sem dado"
 * (nunca pintado como faixa 0) e faixa fora do foco fica esmaecida; mais slug e a
 * entrada de legenda de "sem dado".
 */
import { MISSING_DATA_COLOR } from "../electorate.ts";
import type { MapExportFeatureStyle, MapExportLegendEntry } from "./geometria.ts";

type BandItem = {
  id: string;
  name: string;
  value: number | null;
  band: number;
  valueLabel: string;
  focused: boolean;
};

export function buildBandStyleMap(
  items: BandItem[],
  colors: readonly string[],
  missingColor = MISSING_DATA_COLOR,
): Map<string, MapExportFeatureStyle> {
  const styleById = new Map<string, MapExportFeatureStyle>();
  for (const item of items) {
    const missing = item.value === null || !Number.isFinite(item.value);
    styleById.set(item.id, {
      fillColor: missing ? missingColor : colors[item.band] ?? missingColor,
      valueLabel: item.valueLabel,
      name: item.name,
      muted: !missing && !item.focused,
    });
  }
  return styleById;
}

export function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function missingLegendEntry(label: string, count: number): MapExportLegendEntry[] {
  return count > 0 ? [{ color: MISSING_DATA_COLOR, label, count }] : [];
}
