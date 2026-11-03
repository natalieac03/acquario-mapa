/**
 * Cruzamento do percentual dela com um indicador municipal (dispersão e Pearson).
 *
 * - Geometria em viewBox lógico. X cobre o intervalo observado com folga de 4%; Y parte
 *   do zero, porque % dos válidos é proporção e cortar a base exageraria diferenças.
 * - A descrição em palavras do Pearson é legenda do número exato exibido ao lado, não
 *   substituto dele.
 * - Cada ponto tem alvo de hover maior que a marca; a legenda traz a contagem de municípios.
 */
import { ESTADO } from "../../config/estado.ts";
import { Download, ScatterChart, Sigma, Vote } from "lucide-react";
import type { StatsIndicatorId } from "../../types/candidate/index.ts";
import { formatAnalysisMetricValue } from "../../utils/analysis/index.ts";
import { buildAxisTicks, formatCompactPt } from "../../utils/candidate";
import { buildScatter, PEARSON_MIN_N, STATS_INDICATORS } from "../../utils/candidateStats/index.ts";
import { formatInteger, formatPercent } from "../../utils/electorate";
import { decimalFixo, percentual } from "../../utils/format";
import { classe } from "./comum.ts";

const SC_W = 640;

const SC_H = 330;

const SC_LEFT = 52;

const SC_RIGHT = 14;

const SC_TOP = 14;

const SC_BOTTOM = 40;

function descreverPearson(r: number): string {
  const forca = Math.abs(r);
  const direcao =
    r >= 0
      ? "quanto maior o indicador, maior tende a ser o percentual dela"
      : "quanto maior o indicador, menor tende a ser o percentual dela";
  if (forca < 0.2) return "praticamente nada a ver uma coisa com a outra";
  if (forca < 0.5) return `relação fraca: ${direcao}, mas com muitas exceções`;
  if (forca < 0.8) return `relação moderada: ${direcao}`;
  return `relação forte: ${direcao}, na maioria das cidades`;
}

type Dispersao = NonNullable<ReturnType<typeof buildScatter>>;

function escalasDaDispersao(scatter: Dispersao) {
  const { indicator, points } = scatter;
  const xs = points.map((p) => p.x);
  const xMinRaw = xs.length > 0 ? Math.min(...xs) : 0;
  const xMaxRaw = xs.length > 0 ? Math.max(...xs) : 1;
  const pad = xMaxRaw > xMinRaw ? (xMaxRaw - xMinRaw) * 0.04 : 1;
  const xMin = xMinRaw - pad;
  const xMax = xMaxRaw + pad;
  const yMax = Math.max(1e-6, ...points.map((p) => p.y));
  const plotW = SC_W - SC_LEFT - SC_RIGHT;
  const plotH = SC_H - SC_TOP - SC_BOTTOM;
  return {
    plotW,
    plotH,
    scaleX: (value: number) => SC_LEFT + ((value - xMin) / (xMax - xMin)) * plotW,
    scaleY: (value: number) => SC_TOP + plotH - (value / yMax) * plotH,
    yTicks: buildAxisTicks(yMax).filter((tick) => tick <= yMax),
    xTicks: [0, 1, 2, 3].map((step) => xMinRaw + ((xMaxRaw - xMinRaw) * step) / 3),
    formatXTick: (value: number) => {
      if (indicator.logScale) return formatCompactPt(Math.round(10 ** value));
      if (indicator.id === "electorate") return formatCompactPt(Math.round(value));
      return percentual(value);
    },
  };
}

function GraficoDeDispersao({ scatter }: { scatter: Dispersao }) {
  const { indicator, points } = scatter;
  const { plotW, plotH, scaleX, scaleY, yTicks, xTicks, formatXTick } = escalasDaDispersao(scatter);
  return (
    <svg
      className={classe("stats-chart")}
      viewBox={`0 0 ${SC_W} ${SC_H}`}
      role="img"
      aria-label={`Dispersão: % dos votos válidos por município × ${indicator.label}, ${points.length} municípios`}
    >
      {yTicks.map((tick) => (
        <g key={`y-${tick}`}>
          <line
            x1={SC_LEFT}
            x2={SC_W - SC_RIGHT}
            y1={scaleY(tick)}
            y2={scaleY(tick)}
            className={classe(tick === 0 ? "stats-chart-baseline" : "stats-chart-grid")}
          />
          <text x={SC_LEFT - 6} y={scaleY(tick) + 3} className={classe("stats-chart-tick")} textAnchor="end">
            {formatPercent(tick)}
          </text>
        </g>
      ))}
      {xTicks.map((tick, index) => (
        <text
          key={`x-${index}`}
          x={scaleX(tick)}
          y={SC_TOP + plotH + 16}
          className={classe("stats-chart-tick")}
          textAnchor="middle"
        >
          {formatXTick(tick)}
        </text>
      ))}
      <text x={SC_LEFT + plotW / 2} y={SC_H - 6} className={classe("stats-chart-axis-title")} textAnchor="middle">
        {indicator.label}
        {indicator.logScale ? " — eixo em escala log10" : ""} →
      </text>
      {points.map((point) => (
        <g key={point.ibgeCode} className={classe("stats-scatter-dot")}>
          <title>
            {`${point.nome} · ${formatPercent(point.y)} dos válidos · ${formatAnalysisMetricValue(indicator.id, point.indicadorValor)} · ${formatInteger(point.votos)} votos`}
          </title>
          <circle cx={scaleX(point.x)} cy={scaleY(point.y)} r={9} fill="transparent" />
          <circle cx={scaleX(point.x)} cy={scaleY(point.y)} r={4} className={classe("stats-scatter-mark")} />
        </g>
      ))}
    </svg>
  );
}

function SeletorDoIndicador({
  scatter,
  indicatorId,
  onIndicator,
}: {
  scatter: Dispersao;
  indicatorId: StatsIndicatorId;
  onIndicator: (id: StatsIndicatorId) => void;
}) {
  return (
    <label className={classe("stats-indicator-control")}>
      <span>
        <Vote size={14} aria-hidden /> Indicador do eixo horizontal
      </span>
      <select
        value={indicatorId}
        onChange={(event) => onIndicator(event.target.value as StatsIndicatorId)}
      >
        {STATS_INDICATORS.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
            {item.logScale ? " (escala log)" : ""}
          </option>
        ))}
      </select>
      <small>{scatter.indicator.description}</small>
    </label>
  );
}

function LegendaDaDispersao({ scatter }: { scatter: Dispersao }) {
  const semDado = scatter.semIndicador + scatter.semPercentual;
  return (
    <p className={classe("stats-chart-caption")}>
      Cada ponto é um município {ESTADO.de} · {formatInteger(scatter.points.length)}{" "}
      municípios no gráfico
      {semDado > 0 &&
        ` · ${formatInteger(semDado)} fora por falta de dado (${[
          scatter.semIndicador > 0
            ? `${formatInteger(scatter.semIndicador)} sem o indicador`
            : "",
          scatter.semPercentual > 0
            ? `${formatInteger(scatter.semPercentual)} sem % dos válidos`
            : "",
        ]
          .filter(Boolean)
          .join(" · ")})`}
      .
    </p>
  );
}

function LeituraDoPearson({ scatter }: { scatter: Dispersao }) {
  return (
    <div className={classe("stats-pearson")}>
      <Sigma size={14} aria-hidden />
      {scatter.amostraInsuficiente ? (
        <span>
          Correlação: <strong>amostra insuficiente</strong> — só{" "}
          {formatInteger(scatter.points.length)} municípios no gráfico (mínimo{" "}
          {PEARSON_MIN_N}). Com poucos pontos o número viraria ruído.
        </span>
      ) : scatter.pearson === null ? (
        <span>
          Correlação: <strong>indefinida</strong> — um dos eixos não varia
          entre as cidades, então não há relação para medir.
        </span>
      ) : (
        <span>
          Correlação: <strong>r = {decimalFixo(scatter.pearson, 2)}</strong>{" "}
          — {descreverPearson(scatter.pearson)}. O “r” vai de −1 a 1: quanto
          mais perto de 1 (ou de −1), mais as duas coisas andam juntas; perto
          de 0, nada a ver uma com a outra
          {scatter.indicator.logScale ? " (calculado sobre o log10 do indicador)" : ""}
          .
        </span>
      )}
    </div>
  );
}

export function ScatterSection({
  scatter,
  indicatorId,
  onIndicator,
  onExport,
}: {
  scatter: Dispersao;
  indicatorId: StatsIndicatorId;
  onIndicator: (id: StatsIndicatorId) => void;
  onExport: () => void;
}) {
  const { points } = scatter;
  return (
    <div className={classe("stats-panel")}>
      <div className={classe("stats-panel__heading")}>
        <span>
          <ScatterChart size={14} aria-hidden /> Cruzamento com indicadores
        </span>
        <button
          type="button"
          className={classe("stats-export")}
          onClick={onExport}
          disabled={points.length === 0}
        >
          <Download size={14} aria-hidden /> CSV
        </button>
      </div>

      <p className={classe("stats-note")}>
        Ela foi melhor em cidades com mais mulheres? Mais alfabetizadas? Mais
        idosas? Cada ponto é um município {ESTADO.de}: quanto mais para cima,
        maior o percentual dela na cidade; quanto mais para a direita, maior o
        indicador escolhido abaixo.
      </p>

      <SeletorDoIndicador scatter={scatter} indicatorId={indicatorId} onIndicator={onIndicator} />

      {points.length === 0 ? (
        <p className={classe("stats-note stats-note--warning")}>
          Nenhum município tem, ao mesmo tempo, % dos válidos apurado e este
          indicador — se os snapshots do eleitorado/Censo ainda são
          placeholders, rode <code>bash gerar_dados.sh</code>.
        </p>
      ) : (
        <GraficoDeDispersao scatter={scatter} />
      )}

      {points.length > 0 && <LegendaDaDispersao scatter={scatter} />}

      <LeituraDoPearson scatter={scatter} />
      <p className={classe("stats-note stats-note--warning")}>
        Atenção na leitura: o gráfico compara <strong>cidades</strong>, não
        eleitores. Se cidades com mais mulheres votaram mais nela, isso NÃO
        prova que as mulheres votaram mais nela — e relação não é causa.
      </p>
    </div>
  );
}
