/** Números do eleitorado do município aberto: total, ranking estadual, biometria, deficiência e zonas. */
import { ESTADO } from "../../../config/estado.ts";
import { Accessibility, Fingerprint, MapPinned, Trophy } from "lucide-react";
import { formatInteger, formatPercent } from "../../../utils/electorate";
import type { VisaoDoPerfil } from "../OverviewPanel.tsx";

export function EleitoradoDoMunicipio({ visao }: { visao: VisaoDoPerfil }) {
  const { metrics } = visao;
  return (
    <>
        <div className="primary-stat">
          <span>Eleitorado total</span>
          <strong>{formatInteger(metrics.electorate)}</strong>
          <small>{formatPercent(metrics.stateSharePct)} do eleitorado {ESTADO.de}</small>
        </div>

        <div className="metric-grid">
          <div className="metric-card">
            <Trophy size={17} />
            <span>Ranking estadual</span>
            <strong>{metrics.stateRank}º</strong>
          </div>
          <div className="metric-card">
            <Fingerprint size={17} />
            <span>Com biometria</span>
            <strong>{formatPercent(metrics.biometricsPct)}</strong>
          </div>
          <div className="metric-card">
            <Accessibility size={17} />
            <span>Deficiência cadastrada</span>
            <strong>{formatInteger(metrics.registeredDisability)}</strong>
          </div>
          <div className="metric-card">
            <MapPinned size={17} />
            <span>Zonas eleitorais</span>
            <strong>{metrics.zoneCount}</strong>
          </div>
        </div>
    </>
  );
}
