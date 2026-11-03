/**
 * Gráfico de linhas do crescimento da votação de cada recorte ao longo das eleições.
 *
 * - Segmentos quebram nos pleitos sem apuração: a linha nunca atravessa um buraco
 *   fingindo que há dado ali. A ponte tracejada sobre o buraco liga a identidade da
 *   série, não a medição, por isso não usa a linha cheia.
 * - Rótulo direto na ponta de cada série: a identidade não depende da cor.
 * - Grade recuada (régua, não protagonista) e, no modo base 100, a régua do 100.
 */
import type { GrowthModel, GrowthSeries } from "../../types/candidate/index.ts";
import { formatCompactPt } from "../../utils/candidate";
import { formatInteger } from "../../utils/electorate";
import { classe } from "./comum.ts";
import {
  CHART_H,
  CHART_W,
  CORES_SERIE,
  LEFT,
  RIGHT,
  TOP,
  type GeometriaDoCrescimento,
  type ModoEixo,
} from "./crescimentoComum.ts";

type Ponto = { cx: number; cy: number };

function segmentosDaSerie(serie: GrowthSeries, valores: Array<number | null>, geometria: GeometriaDoCrescimento) {
  const segmentos: Ponto[][] = [];
  let atual: Ponto[] = [];
  serie.points.forEach((_, indice) => {
    const valor = valores[indice];
    if (valor === null) {
      if (atual.length) segmentos.push(atual);
      atual = [];
      return;
    }
    atual.push({ cx: geometria.x(indice), cy: geometria.y(valor) });
  });
  if (atual.length) segmentos.push(atual);
  return segmentos;
}

function SerieDoGrafico({
  serie,
  indiceSerie,
  geometria,
}: {
  serie: GrowthSeries;
  indiceSerie: number;
  geometria: GeometriaDoCrescimento;
}) {
  const cor = CORES_SERIE[indiceSerie % CORES_SERIE.length];
  const valoresSerie = geometria.valores[indiceSerie];
  const segmentos = segmentosDaSerie(serie, valoresSerie, geometria);
  const pontes = segmentos.slice(0, -1).map((segmento, indice) => ({
    de: segmento[segmento.length - 1],
    para: segmentos[indice + 1][0],
  }));
  const ultimo = [...serie.points]
    .map((ponto, indice) => ({ ponto, indice }))
    .reverse()
    .find((item) => valoresSerie[item.indice] !== null);

  return (
    <g>
      {pontes.map((ponte, indice) => (
        <line
          key={`ponte-${indice}`}
          x1={ponte.de.cx}
          y1={ponte.de.cy}
          x2={ponte.para.cx}
          y2={ponte.para.cy}
          stroke={cor}
          strokeWidth={1.5}
          strokeDasharray="3 4"
          opacity={0.45}
        />
      ))}
      {segmentos.map((segmento, indice) => (
        <polyline
          key={indice}
          points={segmento.map((item) => `${item.cx},${item.cy}`).join(" ")}
          fill="none"
          stroke={cor}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {serie.points.map((ponto, indice) =>
        valoresSerie[indice] === null ? null : (
          <circle
            key={ponto.contestId}
            cx={geometria.x(indice)}
            cy={geometria.y(valoresSerie[indice] as number)}
            r={4}
            fill={cor}
            stroke="#ffffff"
            strokeWidth={2}
          >
            <title>
              {`${serie.label} · ${ponto.electionYear} · ${formatInteger(ponto.votos as number)} votos`}
            </title>
          </circle>
        ),
      )}
      {ultimo && (
        <text
          x={geometria.x(ultimo.indice) + 10}
          y={geometria.alturaRotulo(indiceSerie) + 3}
          className={classe("growth-series-label")}
          fill={cor}
        >
          {serie.label.length > 22 ? `${serie.label.slice(0, 21)}…` : serie.label}
        </text>
      )}
    </g>
  );
}

function GradeDoGrafico({ geometria, modo }: { geometria: GeometriaDoCrescimento; modo: ModoEixo }) {
  const { maxVotos, y } = geometria;
  return (
    <>
      {[0, 0.25, 0.5, 0.75, 1].map((fracao) => (
        <g key={fracao}>
          <line
            x1={LEFT}
            x2={CHART_W - RIGHT}
            y1={y(maxVotos * fracao)}
            y2={y(maxVotos * fracao)}
            className={classe(fracao === 0 ? "stats-chart-baseline" : "stats-chart-grid")}
          />
          <text x={LEFT - 8} y={y(maxVotos * fracao) + 3} className={classe("stats-chart-tick")} textAnchor="end">
            {modo === "indice"
              ? Math.round(maxVotos * fracao)
              : formatCompactPt(Math.round(maxVotos * fracao))}
          </text>
        </g>
      ))}
      {modo === "indice" && maxVotos > 100 && (
        <g>
          <line x1={LEFT} x2={CHART_W - RIGHT} y1={y(100)} y2={y(100)} className={classe("growth-base-line")} />
          <text x={CHART_W - RIGHT + 4} y={y(100) - 4} className={classe("stats-chart-tick")}>
            base 100
          </text>
        </g>
      )}
    </>
  );
}

export function GraficoDeCrescimento({
  model,
  geometria,
  modo,
}: {
  model: GrowthModel;
  geometria: GeometriaDoCrescimento;
  modo: ModoEixo;
}) {
  const { n, plotH, x } = geometria;
  return (
    <svg
      className={classe("stats-chart")}
      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
      role="img"
      aria-label={`Votos por eleição de ${model.pleitos[0].electionYear} a ${model.pleitos[n - 1].electionYear}, ${model.series.length} série(s) comparada(s)`}
    >
      <GradeDoGrafico geometria={geometria} modo={modo} />
      {model.pleitos.map((ponto, indice) => (
        <g key={ponto.contestId}>
          <text x={x(indice)} y={TOP + plotH + 18} className={classe("stats-chart-year")} textAnchor="middle">
            {ponto.electionYear}
          </text>
          <text x={x(indice)} y={TOP + plotH + 31} className={classe("stats-chart-office")} textAnchor="middle">
            {ponto.officeShort}
          </text>
        </g>
      ))}
      {model.series.map((serie, indiceSerie) => (
        <SerieDoGrafico key={serie.id} serie={serie} indiceSerie={indiceSerie} geometria={geometria} />
      ))}
    </svg>
  );
}
