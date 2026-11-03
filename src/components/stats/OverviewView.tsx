/**
 * Visão geral da carreira: trajetória de votos por eleição (barras por categoria de cargo).
 *
 * - Geometria em viewBox lógico; o gráfico escala com a janela.
 * - Cada barra tem alvo de clique maior que a marca e abre o pleito.
 * - resultadoLabel vem vazio quando o resultado não é para carimbar no título.
 */
import { CANDIDATA, FLEXAO } from "../../config/campanha.ts";
import { Download, TrendingUp } from "lucide-react";
import { buildAxisTicks, buildTrajectory, formatCompactPt } from "../../utils/candidate";
import { buildCareerOverview, isMunicipalContest } from "../../utils/candidateStats/index.ts";
import { formatInteger } from "../../utils/electorate";
import { percentual } from "../../utils/format";
import { COR_FEDERAL, COR_MUNICIPAL, classe, columnPath } from "./comum.ts";

const TRAJ_W = 640;

const TRAJ_H = 250;

const TRAJ_LEFT = 48;

const TRAJ_RIGHT = 10;

const TRAJ_TOP = 22;

const TRAJ_BOTTOM = 46;

type Trajetoria = ReturnType<typeof buildTrajectory>;
type Geometria = { band: number; barW: number; plotH: number; scaleY: (value: number) => number };

function CartoesDaCarreira({ overview }: { overview: ReturnType<typeof buildCareerOverview> }) {
  const { best, growth } = overview;
  return (
    <div className={classe("stats-cards")}>
      <div className={classe("stats-card")}>
        <span>Melhor votação da carreira</span>
        <strong>{best ? formatInteger(best.votos) : "—"}</strong>
        <small>
          {best
            ? `${best.electionYear} · ${best.officeName}${best.round > 1 ? ` · ${best.round}º turno` : ""}`
            : "sem pleito apurado"}
        </small>
      </div>
      <div className={classe("stats-card")}>
        <span>Crescimento municipal</span>
        <strong>
          {growth
            ? percentual(growth.variacaoPct, { sinal: true })
            : "—"}
        </strong>
        <small>
          {growth
            ? `${growth.officeName}, ${growth.anoAnterior} → ${growth.anoRecente} (mesmo cargo e turno)`
            : "sem dois pleitos municipais comparáveis (mesmo cargo e turno)"}
        </small>
      </div>
      <div className={classe("stats-card")}>
        <span>Municípios alcançados</span>
        <strong>{formatInteger(overview.municipiosAlcancados)}</strong>
        <small>com voto nominal em pelo menos um pleito</small>
      </div>
      <div className={classe("stats-card")}>
        <span>Campanhas disputadas</span>
        <strong>{formatInteger(overview.campanhas)}</strong>
        <small>1º e 2º turno contam como a mesma campanha</small>
      </div>
    </div>
  );
}

function BarraDaTrajetoria({
  point,
  index,
  geometria,
  onSelectContest,
}: {
  point: Trajetoria[number];
  index: number;
  geometria: Geometria;
  onSelectContest: (id: string) => void;
}) {
  const { band, barW, plotH, scaleY } = geometria;
  const x = TRAJ_LEFT + band * index + (band - barW) / 2;
  const y = scaleY(point.votos);
  const height = TRAJ_TOP + plotH - y;
  const center = TRAJ_LEFT + band * index + band / 2;
  const municipal = isMunicipalContest(point);
  const turno = point.round > 1 ? ` · ${point.round}º turno` : "";
  return (
    <g
      className={classe("stats-traj-bar")}
      onClick={() => onSelectContest(point.id)}
    >
      <title>
        {`${point.electionYear} · ${point.officeName}${turno} · ${formatInteger(point.votos)} votos${point.resultadoLabel ? ` · ${point.resultadoLabel}` : ""} — clique para abrir o pleito`}
      </title>
      <rect
        x={TRAJ_LEFT + band * index}
        y={TRAJ_TOP}
        width={band}
        height={plotH + TRAJ_BOTTOM}
        fill="transparent"
      />
      <path
        d={columnPath(x, y, barW, height)}
        fill={municipal ? COR_MUNICIPAL : COR_FEDERAL}
        className={classe("stats-traj-fill")}
      />
      <text x={center} y={y - 6} className={classe("stats-chart-value")} textAnchor="middle">
        {formatCompactPt(point.votos)}
      </text>
      <text x={center} y={TRAJ_TOP + plotH + 15} className={classe("stats-chart-year")} textAnchor="middle">
        {point.electionYear}
      </text>
      <text x={center} y={TRAJ_TOP + plotH + 27} className={classe("stats-chart-office")} textAnchor="middle">
        {point.officeShort}
        {point.round > 1 ? ` · ${point.round}º t.` : ""}
      </text>
      {point.resultadoShort && (
        <text x={center} y={TRAJ_TOP + plotH + 38} className={classe("stats-chart-office")} textAnchor="middle">
          {point.resultadoShort}
        </text>
      )}
    </g>
  );
}

function GraficoDaTrajetoria({
  trajectory,
  onSelectContest,
}: {
  trajectory: Trajetoria;
  onSelectContest: (id: string) => void;
}) {
  const maxVotos = Math.max(...trajectory.map((point) => point.votos));
  const ticks = buildAxisTicks(maxVotos);
  const plotW = TRAJ_W - TRAJ_LEFT - TRAJ_RIGHT;
  const plotH = TRAJ_H - TRAJ_TOP - TRAJ_BOTTOM;
  const band = plotW / Math.max(1, trajectory.length);
  const geometria: Geometria = {
    band,
    barW: Math.min(44, Math.max(14, band - 26)),
    plotH,
    scaleY: (value: number) => TRAJ_TOP + plotH - (maxVotos > 0 ? (value / maxVotos) * plotH : 0),
  };
  return (
    <svg
      className={classe("stats-chart")}
      viewBox={`0 0 ${TRAJ_W} ${TRAJ_H}`}
      role="img"
      aria-label={`Votos por eleição, de ${trajectory[0].electionYear} a ${trajectory[trajectory.length - 1].electionYear}, coloridos por tipo de disputa`}
    >
      {ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={TRAJ_LEFT}
            x2={TRAJ_W - TRAJ_RIGHT}
            y1={geometria.scaleY(tick)}
            y2={geometria.scaleY(tick)}
            className={classe(tick === 0 ? "stats-chart-baseline" : "stats-chart-grid")}
          />
          <text
            x={TRAJ_LEFT - 6}
            y={geometria.scaleY(tick) + 3}
            className={classe("stats-chart-tick")}
            textAnchor="end"
          >
            {formatCompactPt(tick)}
          </text>
        </g>
      ))}
      {trajectory.map((point, index) => (
        <BarraDaTrajetoria
          key={point.id}
          point={point}
          index={index}
          geometria={geometria}
          onSelectContest={onSelectContest}
        />
      ))}
    </svg>
  );
}

export function OverviewView({
  overview,
  trajectory,
  onSelectContest,
  onExport,
}: {
  overview: ReturnType<typeof buildCareerOverview>;
  trajectory: Trajetoria;
  onSelectContest: (id: string) => void;
  onExport: () => void;
}) {
  return (
    <section aria-label="Visão geral da carreira">
      <p className={classe("stats-lede")}>
        Um resumo da carreira inteira. Cada eleição é um universo próprio —
        eleitores, cargo e regras diferentes —, então os votos de pleitos
        distintos <strong>nunca são somados</strong> num total único: o que
        atravessa campanhas é comparação e contagem, não soma.
      </p>

      <CartoesDaCarreira overview={overview} />

      <div className={classe("stats-panel")}>
        <div className={classe("stats-panel__heading")}>
          <span>
            <TrendingUp size={14} aria-hidden /> Trajetória completa
          </span>
          <button type="button" className={classe("stats-export")} onClick={onExport}>
            <Download size={14} aria-hidden /> CSV
          </button>
        </div>
        <div className={classe("stats-legend")} aria-hidden="true">
          <span>
            <i style={{ background: COR_MUNICIPAL }} /> Municipais (prefeita ·
            vereadora)
          </span>
          <span>
            <i style={{ background: COR_FEDERAL }} /> Federais e estaduais
          </span>
        </div>
        <GraficoDaTrajetoria trajectory={trajectory} onSelectContest={onSelectContest} />
        <p className={classe("stats-note")}>
          Cada barra é uma eleição disputada {FLEXAO.pela} {CANDIDATA.nomeTratamento}: a
          altura é o total de votos que {FLEXAO.ela} recebeu naquele ano. Barras azuis são disputas
          de uma cidade só; vermelhas, do estado inteiro — universos diferentes,
          por isso as barras não se somam. Clique numa barra para abrir o
          pleito.
        </p>
      </div>
    </section>
  );
}

