/**
 * Gráfico de votos por eleição: colunas por pleito, série única. O vermelho cheio marca
 * o selecionado e o resto recua; clicar numa barra troca o pleito.
 *
 * - resultadoLabel vem vazio quando não é para carimbar o resultado no título.
 * - Cada coluna tem um alvo de clique maior que a marca, porque a coluna é fina.
 */
import { TrendingUp } from "lucide-react";
import { formatCompactPt } from "../../../utils/candidate";
import { formatInteger } from "../../../utils/electorate";
import { CHART_H, CHART_W, PLOT_BOTTOM, PLOT_LEFT, PLOT_RIGHT, PLOT_TOP, columnPath } from "./comum.ts";
import type { VisaoDaCandidata } from "../CandidatePanel.tsx";

export function GraficoDaTrajetoria({ visao }: { visao: VisaoDaCandidata }) {
  const { onContestChange, contest, trajectory, ticks, plotH, band, barW, scaleY } = visao;
  return (
    <>
        <section className="candidate-chart" aria-label="Votos por eleição">
          <div className="analysis-section-heading">
            <span>
              <TrendingUp size={14} /> Votos por eleição
            </span>
          </div>
          <svg
            viewBox={`0 0 ${CHART_W} ${CHART_H}`}
            role="img"
            aria-label={`Votos totais por eleição, de ${trajectory[0].electionYear} a ${trajectory[trajectory.length - 1].electionYear}`}
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={PLOT_LEFT}
                  x2={CHART_W - PLOT_RIGHT}
                  y1={scaleY(tick)}
                  y2={scaleY(tick)}
                  className={
                    tick === 0 ? "candidate-chart-baseline" : "candidate-chart-grid"
                  }
                />
                <text
                  x={PLOT_LEFT - 5}
                  y={scaleY(tick) + 2.5}
                  className="candidate-chart-tick"
                  textAnchor="end"
                >
                  {formatCompactPt(tick)}
                </text>
              </g>
            ))}
            {trajectory.map((point, index) => {
              const x = PLOT_LEFT + band * index + (band - barW) / 2;
              const y = scaleY(point.votos);
              const height = PLOT_TOP + plotH - y;
              const center = PLOT_LEFT + band * index + band / 2;
              const selected = point.id === contest.id;
              const turno = point.round > 1 ? ` · ${point.round}º turno` : "";
              return (
                <g
                  key={point.id}
                  className={
                    selected
                      ? "candidate-traj-bar candidate-traj-bar--selected"
                      : "candidate-traj-bar"
                  }
                  onClick={() => onContestChange(point.id)}
                >
                  <title>
                    {`${point.electionYear} · ${point.officeName}${turno} · ${formatInteger(point.votos)} votos${point.resultadoLabel ? ` · ${point.resultadoLabel}` : ""}`}
                  </title>
                  <rect
                    x={PLOT_LEFT + band * index}
                    y={PLOT_TOP}
                    width={band}
                    height={plotH + PLOT_BOTTOM}
                    fill="transparent"
                  />
                  <path d={columnPath(x, y, barW, height)} className="candidate-traj-fill" />
                  <text x={center} y={y - 5} className="candidate-chart-value" textAnchor="middle">
                    {formatCompactPt(point.votos)}
                  </text>
                  <text
                    x={center}
                    y={PLOT_TOP + plotH + 13}
                    className="candidate-chart-year"
                    textAnchor="middle"
                  >
                    {point.electionYear}
                  </text>
                  <text
                    x={center}
                    y={PLOT_TOP + plotH + 24}
                    className="candidate-chart-office"
                    textAnchor="middle"
                  >
                    {point.officeShort}
                  </text>
                  {point.resultadoShort && (
                    <text
                      x={center}
                      y={PLOT_TOP + plotH + 34}
                      className="candidate-chart-office"
                      textAnchor="middle"
                    >
                      {point.resultadoShort}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </section>
    </>
  );
}
