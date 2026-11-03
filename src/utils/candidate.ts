/**
 * Motor da aba da candidata (trajetória da candidatura em foco). Puro e sem React.
 * - Nunca média de médias: percentuais saem de somas ou vêm prontos do processamento por
 *   seção. Taxa só com denominador > 0 (eleitorado zerado não é denominador); sem ele o
 *   valor é null e a linha fica FORA do ranking. Arredondamentos declarados: 2 casas em
 *   votos por 1.000 eleitores, 1 casa nas variações e no número compacto do gráfico.
 * - buildElectorateIndex dá null com o snapshot placeholder: "sem arquivo" desabilita a
 *   métrica inteira, "município sem dado" só tira a linha.
 * - Rótulos flexionados moram em `config/campanha.ts` (aqui só wrappers); o CSV leva o cru.
 * - 2º turno é outra disputa. Bairros só se comparam no MESMO cargo e turno (motivo em
 *   buildMunicipalGrowth); com menos de dois pleitos a comparação é null, sem cair no cargo
 *   vizinho. Bairro ausente num pleito é null, não zero. Ranking desempata por votos e nome.
 * - CAPITAL_IBGE (de config/estado.ts) é só DEFAULT da seção de bairros; quando houver
 *   recorte submunicipal fora da capital, o chamador deriva de temRecorteSubmunicipal.
 */
import type {
  BairroComparisonRow,
  BairroComparisonScope,
  BairroRow,
  CandidateContest,
  CandidateDataset,
  CandidateRankingMetric,
  CandidateRankingMetricId,
  CandidateRankingRow,
  CandidateMunicipio,
  ElectorateIndex,
  ElectorateSource,
  TrajectoryPoint,
} from "../types/candidate/index.ts";
import { createCsv, formatCsvDecimal, type CsvCell } from "./csv.ts";
import { decimalPt, inteiro, percentual } from "./format.ts";

import {
  cargoCurto,
  cargoPorExtenso,
  ESTADO,
  foraDaVitrine,
  resultadoCurto,
  resultadoPorExtenso,
} from "../config/campanha.ts";


export const CAPITAL_IBGE = ESTADO.capital.codigoIbge;

export const CANDIDATE_RANKING_METRICS: CandidateRankingMetric[] = [
  {
    id: "votos",
    label: "Votos absolutos",
    shortLabel: "Votos",
    description: "Total de votos nominais da candidatura no município.",
    csvHeader: "Votos",
    requiresElectorate: false,
  },
  {
    id: "percentualValidos",
    label: "% dos votos válidos",
    shortLabel: "% válidos",
    description:
      "Fatia dos votos nominais válidos do cargo que foi para a candidatura.",
    csvHeader: "% dos válidos",
    requiresElectorate: false,
  },
  {
    id: "percentualPartido",
    label: "% do próprio partido",
    shortLabel: "% do partido",
    description:
      "Quanto do voto do partido no município é nominalmente da candidatura.",
    csvHeader: "% do partido",
    requiresElectorate: false,
  },
  {
    id: "votosPorMilEleitores",
    label: "Votos por 1.000 eleitores",
    shortLabel: "Por 1.000 eleitores",
    description:
      "Densidade da votação sobre o eleitorado apto do município — compara " +
      "cidades de tamanhos muito diferentes.",
    csvHeader: "Votos por 1.000 eleitores",
    requiresElectorate: true,
  },
];

export function getCandidateRankingMetric(
  id: CandidateRankingMetricId,
): CandidateRankingMetric {
  return (
    CANDIDATE_RANKING_METRICS.find((metric) => metric.id === id) ??
    CANDIDATE_RANKING_METRICS[0]
  );
}

export function isCandidatePendente(dataset: CandidateDataset): boolean {
  return dataset.metadata.status === "pendente" || dataset.contests.length === 0;
}

export function buildElectorateIndex(source: ElectorateSource): ElectorateIndex {
  const entries = Object.entries(source.municipalities);
  if (source.metadata.status === "pendente" || entries.length === 0) return null;
  const index: Record<string, number> = {};
  for (const [ibge, municipio] of entries) {
    if (municipio.electorate > 0) index[ibge] = municipio.electorate;
  }
  return index;
}

export function votosPorMilEleitores(
  votos: number,
  eleitorado: number | null | undefined,
): number | null {
  if (!eleitorado || eleitorado <= 0) return null;
  return Math.round((votos / eleitorado) * 1000 * 100) / 100;
}


export function formatResultado(resultado: string): string {
  return resultadoPorExtenso(resultado);
}

export function formatResultadoShort(resultado: string): string {
  return resultadoCurto(resultado);
}

export function formatResultadoVitrine(resultado: string): string {
  return foraDaVitrine(resultado) ? "" : resultadoPorExtenso(resultado);
}

export function formatResultadoVitrineShort(resultado: string): string {
  return foraDaVitrine(resultado) ? "" : resultadoCurto(resultado);
}

export function getOfficeShort(officeCode: number, officeName: string): string {
  return cargoCurto(officeCode, officeName);
}

export function getOfficeLabel(
  contest: Pick<CandidateContest, "officeCode" | "officeName" | "round">,
): string {
  const nome = cargoPorExtenso(contest.officeCode, contest.officeName);
  return contest.round > 1 ? `${nome} · ${contest.round}º turno` : nome;
}


export function buildTrajectory(dataset: CandidateDataset): TrajectoryPoint[] {
  return [...dataset.contests]
    .sort(
      (a, b) =>
        a.electionYear - b.electionYear ||
        a.round - b.round ||
        a.officeCode - b.officeCode,
    )
    .map((contest) => ({
      id: contest.id,
      electionYear: contest.electionYear,
      officeCode: contest.officeCode,
      officeName: contest.officeName,
      officeShort: getOfficeShort(contest.officeCode, contest.officeName),
      round: contest.round,
      resultado: contest.candidatura.resultado,
      resultadoLabel: formatResultadoVitrine(contest.candidatura.resultado),
      resultadoShort: formatResultadoVitrineShort(contest.candidatura.resultado),
      partido: contest.candidatura.partido,
      votos: contest.votosNoEstado,
    }));
}

export function getRankingMetricValue(
  municipio: CandidateMunicipio,
  metricId: CandidateRankingMetricId,
  eleitorado: number | null,
): number | null {
  switch (metricId) {
    case "votos":
      return municipio.votos;
    case "percentualValidos":
      return municipio.percentualValidos;
    case "percentualPartido":
      return municipio.percentualDoPartido;
    case "votosPorMilEleitores":
      return votosPorMilEleitores(municipio.votos, eleitorado);
  }
}

export function buildMunicipioRanking(
  contest: CandidateContest,
  metricId: CandidateRankingMetricId,
  electorateIndex: ElectorateIndex,
  limit = 15,
): CandidateRankingRow[] {
  const rows: CandidateRankingRow[] = [];
  for (const [ibge, municipio] of Object.entries(contest.municipios)) {
    const eleitorado = electorateIndex ? (electorateIndex[ibge] ?? null) : null;
    const value = getRankingMetricValue(municipio, metricId, eleitorado);
    if (value === null) continue;
    rows.push({
      ibgeCode: ibge,
      nome: municipio.nome,
      votos: municipio.votos,
      value,
      posicaoNoMunicipio: municipio.posicaoNoMunicipio,
      eleitorado,
    });
  }
  rows.sort(
    (a, b) =>
      b.value - a.value ||
      b.votos - a.votos ||
      a.nome.localeCompare(b.nome, "pt-BR"),
  );
  return rows.slice(0, limit);
}

export function getBairros(
  contest: CandidateContest,
  ibge: string = CAPITAL_IBGE,
): BairroRow[] | null {
  const mapa = contest.bairros?.[ibge];
  if (!mapa) return null;
  const rows = Object.entries(mapa)
    .map(([bairro, votos]) => ({ bairro, votos }))
    .sort(
      (a, b) => b.votos - a.votos || a.bairro.localeCompare(b.bairro, "pt-BR"),
    );
  return rows.length > 0 ? rows : null;
}

export function listContestsComBairros(
  dataset: CandidateDataset,
  ibge: string = CAPITAL_IBGE,
): CandidateContest[] {
  return dataset.contests
    .filter((contest) => {
      const mapa = contest.bairros?.[ibge];
      return !!mapa && Object.keys(mapa).length > 0;
    })
    .sort((a, b) => a.electionYear - b.electionYear || a.round - b.round);
}

export function compareBairros(
  anterior: CandidateContest,
  recente: CandidateContest,
  ibge: string = CAPITAL_IBGE,
): BairroComparisonRow[] {
  const antes = anterior.bairros?.[ibge] ?? {};
  const depois = recente.bairros?.[ibge] ?? {};
  const nomes = new Set([...Object.keys(antes), ...Object.keys(depois)]);
  const rows: BairroComparisonRow[] = [];
  for (const bairro of nomes) {
    const votosAnterior = Object.hasOwn(antes, bairro) ? antes[bairro] : null;
    const votosRecente = Object.hasOwn(depois, bairro) ? depois[bairro] : null;
    const variacaoPct =
      votosAnterior !== null && votosAnterior > 0 && votosRecente !== null
        ? Math.round(((votosRecente - votosAnterior) / votosAnterior) * 1000) / 10
        : null;
    rows.push({ bairro, votosAnterior, votosRecente, variacaoPct });
  }
  rows.sort(
    (a, b) =>
      (b.votosRecente ?? -1) - (a.votosRecente ?? -1) ||
      (b.votosAnterior ?? -1) - (a.votosAnterior ?? -1) ||
      a.bairro.localeCompare(b.bairro, "pt-BR"),
  );
  return rows;
}

export function listContestsComparaveisComBairros(
  dataset: CandidateDataset,
  contest: CandidateContest,
  ibge: string = CAPITAL_IBGE,
): CandidateContest[] {
  return listContestsComBairros(dataset, ibge).filter(
    (item) =>
      item.officeCode === contest.officeCode && item.round === contest.round,
  );
}

export function buildBairroComparisonScope(
  dataset: CandidateDataset,
  contest: CandidateContest,
  ibge: string = CAPITAL_IBGE,
): BairroComparisonScope {
  const pleitos = listContestsComparaveisComBairros(dataset, contest, ibge);
  const anterior = pleitos[0];
  const recente = pleitos[pleitos.length - 1];
  return {
    officeCode: contest.officeCode,
    round: contest.round,
    officeLabel: getOfficeLabel(contest),
    pleitos,
    comparacao:
      pleitos.length >= 2
        ? { anterior, recente, rows: compareBairros(anterior, recente, ibge) }
        : null,
  };
}

export function buildAxisTicks(maxValue: number, tickCount = 3): number[] {
  if (maxValue <= 0) return [0];
  const rawStep = maxValue / tickCount;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step =
    [1, 2, 2.5, 5, 10]
      .map((candidate) => candidate * magnitude)
      .find((candidate) => candidate >= rawStep) ?? 10 * magnitude;
  const ticks: number[] = [];
  for (let value = 0; value <= maxValue + 1e-9; value += step) {
    ticks.push(Math.round(value));
  }
  return ticks;
}


export function formatCompactPt(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${decimalPt(value / 1_000_000)} mi`;
  if (abs >= 1_000) return `${decimalPt(value / 1_000)} mil`;
  return inteiro(value);
}

export function formatRankingValue(
  metricId: CandidateRankingMetricId,
  value: number,
): string {
  if (metricId === "votos") return inteiro(value);
  if (metricId === "votosPorMilEleitores") return decimalPt(value);
  return percentual(value);
}

export function getContestLabel(contest: CandidateContest): string {
  const turno = contest.round > 1 ? ` · ${contest.round}º turno` : "";
  return `${contest.electionYear} · ${contest.officeName}${turno}`;
}

export function createCandidateRankingCsv(
  metricId: CandidateRankingMetricId,
  rows: CandidateRankingRow[],
): string {
  const metric = getCandidateRankingMetric(metricId);
  const headers = ["Posição", "Município", "Votos", metric.csvHeader];
  const body: CsvCell[][] = rows.map((row, index) => [
    index + 1,
    row.nome,
    row.votos,
    metricId === "votos" ? row.value : formatCsvDecimal(row.value),
  ]);
  return createCsv(headers, body);
}

export function getCandidateCsvFilename(
  contest: CandidateContest,
  metricId: CandidateRankingMetricId,
): string {
  const slug = metricId.toLowerCase();
  return `trajetoria-${contest.id}-${slug}.csv`;
}
