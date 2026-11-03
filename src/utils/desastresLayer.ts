import type { AnalysisBand } from "../types/analysis.ts";
import type { DesastresMetric, DesastresMunicipio } from "../types/desastres.ts";
import { calculateQuantileThresholds, getAnalysisBand } from "./analysis/index.ts";
import { MISSING_DATA_COLOR } from "./electorate.ts";

export const DESASTRES_METRICS: Array<{ id: DesastresMetric; label: string; shortLabel: string; monetary?: boolean }> = [
  { id: "quantidade_registros", label: "Registros municipais S2ID", shortLabel: "Registros S2ID" },
  { id: "quantidade_protocolos_distintos", label: "Protocolos distintos", shortLabel: "Protocolos" },
  { id: "quantidade_reconhecida", label: "Reconhecidos", shortLabel: "Reconhecidos" },
  { id: "afetados", label: "Afetados", shortLabel: "Afetados" },
  { id: "total_deslocados", label: "Deslocados", shortLabel: "Deslocados" },
  { id: "mortos", label: "Mortos", shortLabel: "Mortos" },
  { id: "danos_materiais", label: "Danos materiais", shortLabel: "Danos materiais", monetary: true },
  { id: "prejuizo_total_fonte", label: "Prejuízo oficial", shortLabel: "Prejuízo oficial", monetary: true },
];

const number = new Intl.NumberFormat("pt-BR");
const money = new Intl.NumberFormat("pt-BR", {
  style: "currency", currency: "BRL", notation: "compact",
});
export function formatDesastresValue(metric: DesastresMetric, value: string | number | null) {
  if (value === null) return "Sem dados";
  return DESASTRES_METRICS.find((item) => item.id === metric)?.monetary
    ? money.format(Number(value)) : number.format(Number(value));
}

export function buildDesastresLayerModel(rows: DesastresMunicipio[]) {
  const values = rows.map((row) => row.valor === null ? null : Number(row.valor))
    .filter((value): value is number => value !== null && Number.isFinite(value));
  const thresholds = calculateQuantileThresholds(values);
  const bandCounts: Record<AnalysisBand, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
  const items = new Map<string, DesastresMunicipio & { band: AnalysisBand }>();
  for (const row of rows) {
    if (row.valor === null) continue;
    const numeric = Number(row.valor);
    if (!Number.isFinite(numeric)) continue;
    const band = getAnalysisBand(numeric, thresholds);
    bandCounts[band] += 1;
    items.set(String(row.municipio_ibge_codigo), { ...row, band });
  }
  return { items, thresholds, bandCounts, missingColor: MISSING_DATA_COLOR,
    valueFor: (ibge: string) => items.get(String(ibge))?.valor ?? null };
}
