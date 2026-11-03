/**
 * Camada "candidato" do mapa: coroplético do desempenho DELA por município, no pleito e
 * na métrica da aba da candidata. null quando não pode ser oferecida (trajetória pendente
 * ou sem pleito), como o histórico do TSE: quem chama cai na camada padrão e explica.
 * 1. Pleito MUNICIPAL (régua do cargo do TSE, 11/13, nunca lista de anos): fora da cidade
 *    não é zero voto, ela não estava na urna; fora da escala e do ranking, cinza, com o
 *    porquê. Uma cidade só não tem distribuição: passo do meio da rampa, e faixa herdada
 *    de outro pleito não a apaga.
 * 2. Pleito ESTADUAL/FEDERAL: município ausente apurou ZERO voto, e zero é dado; votos
 *    por 1.000 eleitores vale 0 onde há eleitorado, os percentuais (válidos, partido) não.
 * - Por 1.000 eleitores divide pelo ELEITORADO APTO, nunca população, e o texto diz isso.
 *   É o padrão (compara cidades sem a capital comer o mapa); sem eleitorado, votos.
 * - Rampa = POLLING_CANDIDATE_COLORS (mesmo voto nominal, outro recorte). Estado salvo só
 *   vale com o que existe hoje. O tooltip distingue "não disputou" de "falta denominador".
 */
import type { AnalysisBand } from "../types/analysis";
import type {
  CandidateDataset,
  CandidateLayerItem,
  CandidateLayerModel,
  CandidateLayerMunicipio,
  CandidateLayerState,
  CandidateRankingMetricId,
  ElectorateIndex,
} from "../types/candidate/index.ts";
import {
  ALL_ANALYSIS_BANDS,
  calculateQuantileThresholds,
  getAnalysisBand,
  toggleAnalysisBand,
} from "./analysis/index.ts";
import {
  CANDIDATE_RANKING_METRICS,
  formatRankingValue,
  getCandidateRankingMetric,
  getContestLabel,
  getOfficeLabel,
  getRankingMetricValue,
  isCandidatePendente,
  votosPorMilEleitores,
} from "./candidate.ts";
import { getMunicipalScope, isMunicipalContest } from "./candidateStats/index.ts";
import { formatInteger } from "./electorate.ts";
import { POLLING_CANDIDATE_COLORS } from "./pollingPlaces/index.ts";


export const CANDIDATE_LAYER_COLORS = POLLING_CANDIDATE_COLORS;

const DENOMINADOR_NOTAS: Record<CandidateRankingMetricId, string | null> = {
  votos: null,
  percentualValidos:
    "Denominador: votos nominais válidos do cargo apurados no município.",
  percentualPartido:
    "Denominador: votos do partido dela apurados no município.",
  votosPorMilEleitores:
    "Denominador: eleitorado apto do município (TSE) — não a população.",
};

export function getCandidateLayerDenominadorNota(
  metricId: CandidateRankingMetricId,
): string | null {
  return DENOMINADOR_NOTAS[metricId] ?? null;
}

const METRIC_IDS = new Set(CANDIDATE_RANKING_METRICS.map((metric) => metric.id));

export function getDefaultCandidateLayerState(
  dataset: CandidateDataset,
  electorateIndex: ElectorateIndex,
): CandidateLayerState {
  return {
    contestId: dataset.contests[0]?.id ?? "",
    metricId: electorateIndex === null ? "votos" : "votosPorMilEleitores",
    activeBands: [...ALL_ANALYSIS_BANDS],
  };
}

export function sanitizeCandidateLayerState(
  value: unknown,
  dataset: CandidateDataset,
  electorateIndex: ElectorateIndex,
): CandidateLayerState {
  const fallback = getDefaultCandidateLayerState(dataset, electorateIndex);
  if (!value || typeof value !== "object") return fallback;

  const candidate = value as Record<string, unknown>;
  const contestId =
    typeof candidate.contestId === "string" &&
    dataset.contests.some((contest) => contest.id === candidate.contestId)
      ? candidate.contestId
      : fallback.contestId;
  const metricIdBruto =
    typeof candidate.metricId === "string" &&
    METRIC_IDS.has(candidate.metricId as CandidateRankingMetricId)
      ? (candidate.metricId as CandidateRankingMetricId)
      : fallback.metricId;
  const metricId =
    electorateIndex === null &&
    getCandidateRankingMetric(metricIdBruto).requiresElectorate
      ? fallback.metricId
      : metricIdBruto;
  const activeBands = Array.isArray(candidate.activeBands)
    ? Array.from(
        new Set(
          candidate.activeBands.filter(
            (band): band is AnalysisBand =>
              typeof band === "number" &&
              Number.isInteger(band) &&
              band >= 0 &&
              band <= 4,
          ),
        ),
      ).sort((a, b) => a - b)
    : [];

  return {
    contestId,
    metricId,
    activeBands:
      activeBands.length > 0 ? activeBands : [...ALL_ANALYSIS_BANDS],
  };
}

export function toggleCandidateLayerBand(
  activeBands: AnalysisBand[],
  band: AnalysisBand,
) {
  return toggleAnalysisBand(activeBands, band);
}

export type CandidateLayerInput = {
  dataset: CandidateDataset;
  municipios: CandidateLayerMunicipio[];
  electorateIndex: ElectorateIndex;
  state: CandidateLayerState;
};

type Pleito = CandidateDataset["contests"][number];

function valorSemRegistro(metricId: CandidateRankingMetricId, eleitorado: number | null) {
  if (metricId === "votos") return 0;
  if (metricId === "votosPorMilEleitores") return votosPorMilEleitores(0, eleitorado);
  return null;
}

function itemDoMunicipio(
  municipio: CandidateLayerMunicipio,
  contest: Pleito,
  contexto: { metricId: CandidateRankingMetricId; electorateIndex: ElectorateIndex; pleitoMunicipal: boolean },
): CandidateLayerItem {
  const eleitorado = contexto.electorateIndex?.[municipio.ibgeCode] ?? null;
  const registro = contest.municipios[municipio.ibgeCode];

  if (contexto.pleitoMunicipal && !registro) {
    return {
      ibgeCode: municipio.ibgeCode,
      nome: municipio.name,
      votos: null,
      value: null,
      band: null,
      eleitorado,
      status: "foraDaDisputa",
      rank: null,
    };
  }

  const votos = registro ? registro.votos : 0;
  const value = registro
    ? getRankingMetricValue(registro, contexto.metricId, eleitorado)
    : valorSemRegistro(contexto.metricId, eleitorado);
  return {
    ibgeCode: municipio.ibgeCode,
    nome: registro?.nome ?? municipio.name,
    votos,
    value,
    band: null,
    eleitorado,
    status: value === null ? "semDenominador" : "medido",
    rank: null,
  };
}

function classificar(items: CandidateLayerItem[]) {
  const medidos = items.filter((item) => item.value !== null);
  const valores = medidos.map((item) => item.value as number);
  const escalaPorQuantil = valores.length >= 2;
  const thresholds = escalaPorQuantil ? calculateQuantileThresholds(valores) : [];

  for (const item of items) {
    if (item.value === null) continue;
    item.band = escalaPorQuantil
      ? getAnalysisBand(item.value, thresholds)
      : (2 as AnalysisBand);
  }

  const ordenados = [...medidos].sort(
    (a, b) =>
      (b.value as number) - (a.value as number) ||
      (b.votos ?? 0) - (a.votos ?? 0) ||
      a.nome.localeCompare(b.nome, "pt-BR"),
  );
  ordenados.forEach((item, index) => {
    item.rank = index + 1;
  });
  return { medidos, escalaPorQuantil, thresholds };
}

export function buildCandidateLayerModel(
  input: CandidateLayerInput,
): CandidateLayerModel | null {
  const { dataset, municipios, electorateIndex, state } = input;
  if (isCandidatePendente(dataset)) return null;

  const contest =
    dataset.contests.find((item) => item.id === state.contestId) ??
    dataset.contests[0] ??
    null;
  if (!contest) return null;

  const eleitoradoPendente = electorateIndex === null;
  const metricId: CandidateRankingMetricId =
    eleitoradoPendente && getCandidateRankingMetric(state.metricId).requiresElectorate
      ? "votos"
      : state.metricId;
  const pleitoMunicipal = isMunicipalContest(contest);
  const items = municipios.map((municipio) =>
    itemDoMunicipio(municipio, contest, { metricId, electorateIndex, pleitoMunicipal }),
  );
  const { medidos, escalaPorQuantil, thresholds } = classificar(items);

  return {
    contest,
    contestLabel: getContestLabel(contest),
    officeLabel: getOfficeLabel(contest),
    metric: getCandidateRankingMetric(metricId),
    metricId,
    eleitoradoPendente,
    escopoMunicipal: getMunicipalScope(contest),
    escalaPorQuantil,
    thresholds,
    bandCounts: ALL_ANALYSIS_BANDS.map(
      (band) => items.filter((item) => item.band === band).length,
    ),
    activeBands: escalaPorQuantil
      ? [...state.activeBands]
      : [...ALL_ANALYSIS_BANDS],
    allItems: items,
    medidosCount: medidos.length,
    semDenominadorCount: items.filter((item) => item.status === "semDenominador")
      .length,
    foraDaDisputaCount: items.filter((item) => item.status === "foraDaDisputa")
      .length,
    denominadorNota: getCandidateLayerDenominadorNota(metricId),
  };
}

export function getCandidateLayerRangeLabel(
  metricId: CandidateRankingMetricId,
  thresholds: number[],
  band: AnalysisBand,
): string {
  if (band === 0) {
    return `Até ${formatRankingValue(metricId, thresholds[0] ?? 0)}`;
  }
  if (band === 4) {
    return `Acima de ${formatRankingValue(metricId, thresholds[3] ?? 0)}`;
  }
  return `> ${formatRankingValue(metricId, thresholds[band - 1] ?? 0)} até ${formatRankingValue(metricId, thresholds[band] ?? 0)}`;
}

export function getCandidateLayerShortLabel(model: CandidateLayerModel): string {
  return `${model.contest.candidatura.nomeUrna} · ${model.metric.shortLabel}`;
}

export function describeCandidateLayer(model: CandidateLayerModel): string {
  const base = `${model.contest.electionYear} · ${model.officeLabel}`;
  if (model.metricId === "votosPorMilEleitores") {
    return `${base} · por 1.000 eleitores aptos, não habitantes`;
  }
  return `${base} · ${model.metric.shortLabel.toLowerCase()}`;
}

export function describeCandidateLayerItem(
  model: CandidateLayerModel,
  item: CandidateLayerItem | null | undefined,
): string {
  if (!item) return "Sem dado da candidatura neste município";

  if (item.status === "foraDaDisputa") {
    const cidade = model.escopoMunicipal?.nome ?? "outra cidade";
    return `Fora da disputa — ${model.contest.electionYear} foi pleito municipal, disputado em ${cidade}`;
  }

  if (item.status === "semDenominador") {
    const votos = `${formatInteger(item.votos ?? 0)} votos`;
    if (model.metricId === "votosPorMilEleitores") {
      return `${votos} · sem eleitorado apurado, fica fora da escala`;
    }
    if (model.metricId === "percentualPartido") {
      return `${votos} · sem voto do partido apurado, fica fora da escala`;
    }
    return `${votos} · sem denominador apurado, fica fora da escala`;
  }

  const valor = formatRankingValue(model.metricId, item.value as number);
  if (model.metricId === "votos") return `${valor} votos`;
  return `${valor} · ${formatInteger(item.votos ?? 0)} votos`;
}
