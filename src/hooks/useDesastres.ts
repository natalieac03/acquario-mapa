import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../auth/api";
import type { DesastresDistribuicao, DesastresEvento, DesastresFilters,
  DesastresMetric, DesastresMunicipio, DesastresResumo, DesastresSerieItem, Pagina } from "../types/desastres";

export const DEFAULT_DESASTRES_FILTERS: DesastresFilters = { ano: null, mes: null, municipio: null,
  tipologia: null, grupo: null, status: null, is_reconhecido: null, is_desastre_natural: null };

function query(filters: DesastresFilters) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value !== null) params.set(key, String(value)); });
  return params.toString();
}

export function useDesastres(filters: DesastresFilters, metric: DesastresMetric, granularidade: "ano" | "mes", enabled = true) {
  const [data, setData] = useState<{ resumo: DesastresResumo | null; municipios: DesastresMunicipio[];
    serie: DesastresSerieItem[]; tipologias: DesastresDistribuicao[]; grupos: DesastresDistribuicao[];
    eventos: DesastresEvento[] }>({ resumo: null, municipios: [], serie: [], tipologias: [], grupos: [], eventos: [] });
  const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null);
  const qs = useMemo(() => query(filters), [filters]);
  useEffect(() => { const controller = new AbortController();
    if (!enabled) { setLoading(false); return () => controller.abort(); }
    const suffix = qs ? `${qs}&` : "";
    setLoading(true); setError(null);
    void Promise.all([
      apiRequest<DesastresResumo>(`/desastres/resumo?${qs}`, { signal: controller.signal }),
      apiRequest<Pagina<DesastresMunicipio>>(`/desastres/municipios?${suffix}metric=${metric}&sort_by=${metric}&order=desc&limit=500`, { signal: controller.signal }),
      apiRequest<DesastresSerieItem[]>(`/desastres/serie?${suffix}granularidade=${granularidade}`, { signal: controller.signal }),
      apiRequest<DesastresDistribuicao[]>(`/desastres/tipologias?${qs}`, { signal: controller.signal }),
      apiRequest<DesastresDistribuicao[]>(`/desastres/grupos?${qs}`, { signal: controller.signal }),
      apiRequest<Pagina<DesastresEvento>>(`/desastres/eventos?${suffix}limit=20`, { signal: controller.signal }),
    ]).then(([resumo, municipios, serie, tipologias, grupos, eventos]) => {
      if (!controller.signal.aborted) setData({ resumo, municipios: municipios.items, serie, tipologias, grupos, eventos: eventos.items });
    }).catch((cause) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Não foi possível carregar desastres."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort(); }, [qs, metric, granularidade, enabled]);
  return { ...data, loading, error };
}
