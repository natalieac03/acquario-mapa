/**
 * Legenda da camada de locais de votação (índice, percentual ou voto da candidata).
 *
 * No índice o nome do bloco vem antes do intervalo; no percentual e no voto da
 * candidata o rótulo já é o intervalo. `candidateName` é o nome de urna dela
 * ("" fora da medida de voto dela); `candidateRate` indica votos por 1.000
 * eleitores. Locais dela ausentes do cadastro (o TSE renumera locais entre
 * eleições) são contados e declarados como medida de confiança do recorte,
 * nunca calados.
 */
import { RotateCcw, School } from "lucide-react";
import type { AnalysisBand } from "../types/analysis";
import type { PollingMetric, PollingViewMode } from "../types/pollingPlaces";
import { ALL_ANALYSIS_BANDS } from "../utils/analysis/index.ts";
import { formatInteger, MISSING_DATA_COLOR } from "../utils/electorate";
import {
  getPollingBandLabel,
  getPollingMetricColors,
  getPollingMetricShortLabel,
  getPollingRangeLabel,
} from "../utils/pollingPlaces/index.ts";

type PollingLegendProps = {
  viewMode: PollingViewMode;
  metric: PollingMetric;
  partyCode: string;
  candidateName: string;
  candidateRate: boolean;
  candidateUnmatchedPlaceCount: number;
  candidateUnmatchedVotes: number;
  thresholds: number[];
  bandCounts: number[];
  missingValueCount: number;
  placesWithoutCoordinateCount: number;
  activeBands: AnalysisBand[];
  waveYear: number;
  bubbleCount: number;
  hiddenBubbleCount: number;
  onToggleBand: (band: AnalysisBand) => void;
  onShowAllBands: () => void;
};

type Medida = "candidata" | "partido" | "indice";

const SEM_VALOR_DA_MEDIDA: Record<Medida, string> = {
  candidata: "Fora da disputa (ela não era candidata aqui)",
  partido: "Sem voto apurado neste pleito",
  indice: "Sem índice neste pleito",
};

type Descricao = { candidateName: string; candidateRate: boolean; waveYear: number };

const DESCRICAO_DA_MEDIDA: Record<Medida, (dados: Descricao) => string> = {
  candidata: ({ candidateName, candidateRate }) =>
    `votos nominais ${candidateName ? `de ${candidateName}` : "da candidata"}${candidateRate ? " por 1.000 eleitores" : ""}, faixas por quantil do recorte`,
  partido: () => "percentual sobre os votos apurados de cada unidade",
  indice: ({ waveYear }) => `onda ${waveYear} do survey`,
};

export function PollingLegend({
  viewMode,
  metric,
  partyCode,
  candidateName,
  candidateRate,
  candidateUnmatchedPlaceCount,
  candidateUnmatchedVotes,
  thresholds,
  bandCounts,
  missingValueCount,
  placesWithoutCoordinateCount,
  activeBands,
  waveYear,
  bubbleCount,
  hiddenBubbleCount,
  onToggleBand,
  onShowAllBands,
}: PollingLegendProps) {
  const allBandsActive = activeBands.length === ALL_ANALYSIS_BANDS.length;
  const unitLabel = viewMode === "neighborhoods" ? "bairros" : "locais";
  const isPartyShare = metric === "votoPartido";
  const isCandidate = metric === "votosCandidata";
  const labelOptions = { rate: candidateRate, nome: candidateName || undefined };
  const metricLabel = getPollingMetricShortLabel(metric, partyCode, labelOptions);
  const colors = getPollingMetricColors(metric);
  const medida: Medida = isCandidate ? "candidata" : isPartyShare ? "partido" : "indice";

  return (
    <section
      className="electorate-legend"
      aria-label={`Legenda: ${metricLabel} por ${unitLabel}`}
    >
      <div className="legend-title">
        <School size={16} />
        <span>Locais de votação · {metricLabel}</span>
        {!allBandsActive && (
          <button
            type="button"
            onClick={onShowAllBands}
            aria-label="Mostrar todas as faixas"
            title="Mostrar todas as faixas"
          >
            <RotateCcw size={13} />
          </button>
        )}
      </div>

      <div className="legend-scale">
        {ALL_ANALYSIS_BANDS.map((band) => {
          const active = activeBands.includes(band);
          const label =
            isPartyShare || isCandidate
              ? getPollingRangeLabel(metric, thresholds, band, labelOptions)
              : `${getPollingBandLabel(metric, thresholds, band)} · ${getPollingRangeLabel(metric, thresholds, band)}`;
          return (
            <button
              className={`legend-item ${active ? "legend-item--active" : ""}`}
              type="button"
              key={band}
              aria-pressed={active}
              title={label}
              onClick={() => onToggleBand(band)}
            >
              <span
                className="legend-swatch"
                style={{ backgroundColor: colors[band] }}
              />
              <span>{label}</span>
              <small>{bandCounts[band]}</small>
            </button>
          );
        })}
        {missingValueCount > 0 && (
          <div className="legend-item legend-item--missing">
            <span
              className="legend-swatch"
              style={{ backgroundColor: MISSING_DATA_COLOR }}
            />
            <span>
              {SEM_VALOR_DA_MEDIDA[medida]}
            </span>
            <small>{missingValueCount}</small>
          </div>
        )}
      </div>

      <small>
        {formatInteger(bubbleCount)} bolhas ({unitLabel}) · área proporcional ao
        eleitorado ·{" "}
        {DESCRICAO_DA_MEDIDA[medida]({ candidateName, candidateRate, waveYear })}
        {hiddenBubbleCount > 0
          ? ` · ${formatInteger(hiddenBubbleCount)} bolhas menores fora do desenho (filtre por município para vê-las)`
          : ""}
        {placesWithoutCoordinateCount > 0
          ? ` · ${formatInteger(placesWithoutCoordinateCount)} locais sem coordenada ficam fora do mapa e contam no bairro`
          : ""}
        {isCandidate && candidateUnmatchedPlaceCount > 0
          ? ` · ${formatInteger(candidateUnmatchedPlaceCount)} locais com voto dela não existem no cadastro (${formatInteger(candidateUnmatchedVotes)} votos fora do mapa)`
          : ""}
        {viewMode === "neighborhoods"
          ? " · bairro = agregação de locais, não polígono"
          : ""}
      </small>
    </section>
  );
}
