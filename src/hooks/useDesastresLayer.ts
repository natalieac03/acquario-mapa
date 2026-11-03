import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../auth/api";
import type { AnalysisBand } from "../types/analysis";
import type { DesastresFilters, DesastresMetric } from "../types/desastres";
import { ALL_ANALYSIS_BANDS } from "../utils/analysis/index.ts";
import { buildDesastresLayerModel } from "../utils/desastresLayer";
import { DEFAULT_DESASTRES_FILTERS, useDesastres } from "./useDesastres";

export { DESASTRES_METRICS } from "../utils/desastresLayer";

export function useDesastresLayer(enabled: boolean, selectedIbge: string | null = null) {
  const [filters, setFilters] = useState<DesastresFilters>(DEFAULT_DESASTRES_FILTERS);
  const [metric, setMetric] = useState<DesastresMetric>("quantidade_registros");
  const [granularidade, setGranularidade] = useState<"ano" | "mes">("ano");
  const [activeBands, setActiveBands] = useState<AnalysisBand[]>([...ALL_ANALYSIS_BANDS]);
  const data = useDesastres(filters, metric, granularidade, enabled);
  const model = useMemo(() => buildDesastresLayerModel(data.municipios), [data.municipios]);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  useEffect(() => {
    if (!enabled || !selectedIbge) { setDetail(null); setDetailLoading(false); return; }
    const controller = new AbortController(); const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== null && key !== "municipio") params.set(key, String(value));
    });
    setDetailLoading(true);
    void apiRequest<Record<string, unknown>>(`/desastres/municipios/${selectedIbge}?${params}`, { signal: controller.signal })
      .then((response) => { if (!controller.signal.aborted) setDetail(response); })
      .catch(() => { if (!controller.signal.aborted) setDetail(null); })
      .finally(() => { if (!controller.signal.aborted) setDetailLoading(false); });
    return () => controller.abort();
  }, [enabled, selectedIbge, filters]);
  const updateFilters = useCallback((patch: Partial<DesastresFilters>) => {
    setFilters((current) => ({ ...current, ...patch, municipio: null }));
  }, []);
  const toggleBand = useCallback((band: AnalysisBand) => setActiveBands((current) => {
    const next = current.includes(band) ? current.filter((item) => item !== band) : [...current, band].sort();
    return next.length ? next : [...ALL_ANALYSIS_BANDS];
  }), []);
  const showAllBands = useCallback(() => setActiveBands([...ALL_ANALYSIS_BANDS]), []);
  return { ...data, filters, metric, granularidade, activeBands, model, detail, detailLoading,
    setMetric, setGranularidade, updateFilters, toggleBand, showAllBands };
}

export type DesastresLayerController = ReturnType<typeof useDesastresLayer>;
