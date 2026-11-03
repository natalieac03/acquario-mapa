/**
 * Faixas, ranking e bolhas da camada de locais.
 *
 * - Índice e percentual têm escala fixa; o voto da candidata sai por quantil do
 *   RECORTE, declarado na legenda. O agregado municipal tem régua própria: total de
 *   uma cidade e voto de um local não cabem na mesma escala.
 * - Ranking, faixas e cor saem do valor da MÉTRICA ATIVA: unidade sem valor fica
 *   fora de tudo, nunca no fim da fila como se valesse zero.
 * - O teto de bolhas afeta APENAS o desenho: ranking, CSV, resumo e índice seguem
 *   sobre todas as unidades do recorte.
 */
import type { AnalysisBand } from "../../types/analysis";
import type {
  PollingBubble,
  PollingMunicipalityAggregate,
  PollingState,
  PollingUnit,
} from "../../types/pollingPlaces";
import type { PartySpectrumRegistry } from "../../types/spectrum";
import { calculateQuantileThresholds, getAnalysisBand } from "../analysis/index.ts";
import { MISSING_DATA_COLOR } from "../electorate.ts";
import { getPollingBubbleRadius, getPollingMetricColors, getPollingThresholds } from "./configuracao.ts";
import type { MetricaDosLocais } from "./medicao.ts";

function comValor(valores: Array<number | null>) {
  return valores.filter((value): value is number => value !== null);
}

function faixaDe(valor: number | null, cortes: number[]) {
  return valor === null ? (0 as AnalysisBand) : getAnalysisBand(valor, cortes);
}

export function cortesDasFaixas(
  metric: MetricaDosLocais,
  registry: PartySpectrumRegistry,
  unidades: readonly PollingUnit[],
  municipais: readonly PollingMunicipalityAggregate[],
) {
  const thresholds = getPollingThresholds(metric, registry, comValor(unidades.map((unit) => unit.value)));
  const municipalityThresholds =
    metric === "votosCandidata"
      ? calculateQuantileThresholds(comValor(municipais.map((item) => item.value)))
      : thresholds;
  return { thresholds, municipalityThresholds };
}

export function classificarMunicipios(
  municipais: readonly PollingMunicipalityAggregate[],
  cortes: number[],
): PollingMunicipalityAggregate[] {
  return municipais.map((item) => ({ ...item, band: faixaDe(item.value, cortes) }));
}

export function classificarUnidades(unidades: readonly PollingUnit[], cortes: number[]): PollingUnit[] {
  const ranked = unidades
    .filter((unit) => unit.value !== null)
    .slice()
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0) || a.name.localeCompare(b.name, "pt-BR"));
  const rankById = new Map(ranked.map((unit, position) => [unit.id, position + 1]));
  return unidades.map((unit) => ({
    ...unit,
    band: faixaDe(unit.value, cortes),
    rank: rankById.get(unit.id) ?? 0,
  }));
}

export function filtrarUnidades(unidades: readonly PollingUnit[], state: PollingState) {
  const activeBandSet = new Set(state.activeBands);
  const direction = state.sortDirection === "desc" ? -1 : 1;
  return unidades
    .filter((unit) => unit.value !== null && activeBandSet.has(unit.band))
    .sort(
      (a, b) =>
        ((a.value ?? 0) - (b.value ?? 0)) * direction ||
        a.name.localeCompare(b.name, "pt-BR"),
    );
}

export function montarBolhas(
  unidades: readonly PollingUnit[],
  entrada: { metric: MetricaDosLocais; focadas: readonly PollingUnit[]; maxBubbles: number },
) {
  const mappedUnits = unidades.filter((unit) => unit.latitude !== null && unit.longitude !== null);
  const maximumElectorate = mappedUnits.reduce((maximum, unit) => Math.max(maximum, unit.electorate), 0);
  const focusedIds = new Set(entrada.focadas.map((unit) => unit.id));
  const drawableUnits = mappedUnits
    .slice()
    .sort((a, b) => b.electorate - a.electorate || a.name.localeCompare(b.name, "pt-BR"))
    .slice(0, Math.max(entrada.maxBubbles, 0));
  const cores = getPollingMetricColors(entrada.metric);
  const bubbles: PollingBubble[] = drawableUnits.map((unit) => ({
    id: unit.id,
    kind: unit.kind,
    name: unit.name,
    ibgeCode: unit.ibgeCode,
    municipalityName: unit.municipalityName,
    neighborhood: unit.neighborhood,
    latitude: unit.latitude as number,
    longitude: unit.longitude as number,
    radius: getPollingBubbleRadius(unit.electorate, maximumElectorate),
    color: unit.value === null ? MISSING_DATA_COLOR : cores[unit.band],
    value: unit.value,
    electorate: unit.electorate,
    coveragePct: unit.coveragePct,
    placeCount: unit.placeCount,
    focused: focusedIds.has(unit.id),
    candidateInScope: unit.candidateInScope,
  }));
  return { bubbles, hiddenBubbleCount: mappedUnits.length - drawableUnits.length };
}
