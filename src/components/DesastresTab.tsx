import { CloudLightning, LoaderCircle } from "lucide-react";
import type { AnalysisBand } from "../types/analysis";
import type { DesastresFilters, DesastresMetric } from "../types/desastres";
import { DESASTRES_METRICS, type DesastresLayerController } from "../hooks/useDesastresLayer";
import { ELECTORATE_COLORS, MISSING_DATA_COLOR } from "../utils/electorate";
import { ESTADO } from "../config/estado";
import { formatDesastresValue } from "../utils/desastresLayer";
import { DesastresCards } from "./desastres/DesastresCards";
import { DesastresRanking } from "./desastres/DesastresRanking";
import { DesastresSerie } from "./desastres/DesastresSerie";
import { DesastresTipologias } from "./desastres/DesastresTipologias";
import { DesastresMunicipioDetail } from "./desastres/DesastresMunicipioDetail";
import { DesastresMethodology } from "./desastres/DesastresMethodology";

export function DesastresTab({ controller, onSelectMunicipality }: {
  controller: DesastresLayerController; onSelectMunicipality: (id: string) => void;
}) {
  const { filters } = controller;
  const update = (patch: Partial<DesastresFilters>) => controller.updateFilters(patch);
  return <div className="desastres-aba" aria-busy={controller.loading}>
    <div className="desastres-aba__cabecalho"><CloudLightning size={18}/><div><strong>Desastres</strong><span>Atlas S2ID · Rio Grande do Sul</span></div></div>
    <div className="desastres-controls">
      <label>Ano<select aria-label="Ano" value={filters.ano ?? ""} onChange={(e) => update({ ano: e.target.value ? Number(e.target.value) : null })}><option value="">Todos</option><option>2023</option><option>2024</option><option>2025</option></select></label>
      <label>Mês<select aria-label="Mês" value={filters.mes ?? ""} onChange={(e) => update({ mes: e.target.value ? Number(e.target.value) : null })}><option value="">Todos</option>{Array.from({length:12},(_,i)=><option key={i+1}>{i+1}</option>)}</select></label>
      <label>Status<select aria-label="Status" value={filters.status ?? ""} onChange={(e) => update({ status: (e.target.value || null) as DesastresFilters["status"], is_reconhecido: null })}><option value="">Todos</option><option>Registro</option><option>Reconhecido</option></select></label>
      <label>Natureza<select aria-label="Natureza" value={filters.is_desastre_natural === null ? "" : String(filters.is_desastre_natural)} onChange={(e) => update({is_desastre_natural: e.target.value === "" ? null : e.target.value === "true"})}><option value="">Todas</option><option value="true">Naturais</option><option value="false">Não naturais</option></select></label>
      <label>Métrica<select aria-label="Métrica" value={controller.metric} onChange={(e) => controller.setMetric(e.target.value as DesastresMetric)}>{DESASTRES_METRICS.map((item)=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
      <label>Série<select aria-label="Granularidade" value={controller.granularidade} onChange={(e)=>controller.setGranularidade(e.target.value as "ano"|"mes")}><option value="ano">Anual</option><option value="mes">Mensal</option></select></label>
    </div>
    {controller.loading && <p role="status"><LoaderCircle className="spin" size={16}/> Carregando dados…</p>}
    {controller.error && <p className="desastres-error" role="alert">{controller.error}</p>}
    {!controller.loading && !controller.error && controller.municipios.length === 0 && <p>Nenhum registro no recorte selecionado.</p>}
    <DesastresCards resumo={controller.resumo}/>
    <DesastresRanking rows={controller.municipios} onSelect={onSelectMunicipality}/>
    <DesastresSerie rows={controller.serie}/><DesastresTipologias rows={controller.tipologias}/>
    <DesastresMunicipioDetail detail={controller.detail} loading={controller.detailLoading}/>
    <DesastresMethodology/>
  </div>;
}

function bandLabel(thresholds: number[], band: AnalysisBand, metric: DesastresMetric) {
  const value = band === 0 ? thresholds[0] : band === 4 ? thresholds[3] : thresholds[band];
  return band === 4 ? `Acima de ${formatDesastresValue(metric, value ?? 0)}` : `Até ${formatDesastresValue(metric, value ?? 0)}`;
}

export function DesastresLegend({ controller }: { controller: DesastresLayerController }) {
  return <div className="emendas-legenda" aria-label="Faixas da camada de desastres">
    {([0,1,2,3,4] as AnalysisBand[]).map((band) => <button key={band} type="button" className={controller.activeBands.includes(band) ? "emendas-legenda__faixa" : "emendas-legenda__faixa is-off"} onClick={() => controller.toggleBand(band)}><span className="emendas-legenda__cor" style={{backgroundColor:ELECTORATE_COLORS[band]}}/><span>{bandLabel(controller.model.thresholds, band, controller.metric)}</span><small>{controller.model.bandCounts[band]}</small></button>)}
    <div className="emendas-legenda__faixa"><span className="emendas-legenda__cor" style={{backgroundColor:MISSING_DATA_COLOR}}/><span>Sem dados</span><small>{ESTADO.municipios-controller.model.items.size}</small></div>
  </div>;
}
