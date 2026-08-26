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
} from "../types/candidate";
import { createCsv, formatCsvDecimal, type CsvCell } from "./csv.ts";

import {
  cargoCurto,
  cargoPorExtenso,
  ESTADO,
  foraDaVitrine,
  resultadoCurto,
  resultadoPorExtenso,
} from "../config/campanha.ts";
/**
 * Motor da aba da candidata (trajetória de uma candidatura em foco). Puro e sem
 * React. Disciplina de cálculo:
 *
 * - nunca média de médias: percentuais saem de somas ou vêm prontos do
 *   processamento por seção;
 * - percentual/taxa só existe com denominador > 0; sem denominador o valor é
 *   null e a linha fica FORA do ranking (não vira 0);
 * - arredondamentos são declarados na função que os faz.
 */


/**
 * Capital do estado configurado. Continua sendo só um DEFAULT de parâmetro —
 * a seção de bairros usa a capital quando ninguém escolheu município — mas a
 * origem agora é `config/estado.ts`, não uma constante chamada Goiânia. O
 * passo seguinte, quando o recorte submunicipal existir fora da capital, é o
 * chamador derivar o município de `contest.temRecorteSubmunicipal` em vez de
 * confiar neste default.
 */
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

/** true enquanto o JSON da candidata for o placeholder do repositório. */
export function isCandidatePendente(dataset: CandidateDataset): boolean {
  return dataset.metadata.status === "pendente" || dataset.contests.length === 0;
}

/**
 * ibge -> eleitorado. null quando o snapshot ainda é placeholder: a métrica
 * "por 1.000 eleitores" precisa distinguir "sem arquivo" (desabilita a métrica
 * inteira) de "município sem dado" (só a linha fica de fora).
 */
export function buildElectorateIndex(source: ElectorateSource): ElectorateIndex {
  const entries = Object.entries(source.municipalities);
  if (source.metadata.status === "pendente" || entries.length === 0) return null;
  const index: Record<string, number> = {};
  for (const [ibge, municipio] of entries) {
    // Eleitorado zerado não vira denominador: taxa sobre 0 não existe.
    if (municipio.electorate > 0) index[ibge] = municipio.electorate;
  }
  return index;
}

/**
 * Votos por 1.000 eleitores, arredondado (declarado) a 2 casas.
 * Sem eleitorado positivo não há taxa: null, nunca 0.
 */
export function votosPorMilEleitores(
  votos: number,
  eleitorado: number | null | undefined,
): number | null {
  if (!eleitorado || eleitorado <= 0) return null;
  return Math.round((votos / eleitorado) * 1000 * 100) / 100;
}

/**
 * Rótulos flexionados moram em `config/campanha.ts` — aqui só ficam os
 * wrappers com as assinaturas históricas, para os componentes não mudarem
 * todos de uma vez.
 *
 * Antes estes mapas viviam neste arquivo, escritos no feminino direto
 * ("Eleita", "Deputada Federal"). Numa instalação masculina a tela inteira
 * tratava o candidato no feminino sem quebrar build nem teste — foi por isso
 * que a flexão saiu daqui.
 */

/** Traduz o DS_SIT_TOT_TURNO do TSE para um rótulo curto de interface. */
export function formatResultado(resultado: string): string {
  return resultadoPorExtenso(resultado);
}

/** Idem, na versão que cabe sob a barra do gráfico. */
export function formatResultadoShort(resultado: string): string {
  return resultadoCurto(resultado);
}

/** Rótulo de resultado para a tela; string vazia quando não se mostra. */
export function formatResultadoVitrine(resultado: string): string {
  return foraDaVitrine(resultado) ? "" : resultadoPorExtenso(resultado);
}

/** Idem, na versão curta que cabe sob a barra do gráfico. */
export function formatResultadoVitrineShort(resultado: string): string {
  return foraDaVitrine(resultado) ? "" : resultadoCurto(resultado);
}

export function getOfficeShort(officeCode: number, officeName: string): string {
  return cargoCurto(officeCode, officeName);
}

/**
 * Nome do que está sendo comparado: o cargo disputado, com o turno anexado só
 * quando ele existe (> 1). 2º turno é outra disputa: dois nomes na urna, outro
 * eleitorado efetivo.
 */
export function getOfficeLabel(
  contest: Pick<CandidateContest, "officeCode" | "officeName" | "round">,
): string {
  const nome = cargoPorExtenso(contest.officeCode, contest.officeName);
  return contest.round > 1 ? `${nome} · ${contest.round}º turno` : nome;
}


/**
 * Série do gráfico central: uma barra por pleito, sempre ascendente por ano
 * (2014 -> 2024), mesmo que o JSON venha do mais recente para o mais antigo.
 */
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
      // Rótulos de VITRINE: o campo cru fica logo acima, intacto, para o CSV.
      resultadoLabel: formatResultadoVitrine(contest.candidatura.resultado),
      resultadoShort: formatResultadoVitrineShort(contest.candidatura.resultado),
      partido: contest.candidatura.partido,
      votos: contest.votosNoEstado,
    }));
}

/**
 * Valor da métrica para um município. Percentuais chegam prontos do
 * processamento por seção (sobre somas, nunca média de médias).
 */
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

/**
 * Ranking municipal da eleição selecionada. Linha sem valor (denominador
 * ausente) fica fora. Empates desempatam por votos e depois por nome, para a
 * ordem ser estável entre renderizações.
 */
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

/** Bairros de um município no pleito, do mais votado para o menos. */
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

/** Pleitos com recorte de bairros para o município, em ordem cronológica. */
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

/**
 * Comparação bairro a bairro entre dois pleitos com recorte submunicipal.
 * Bairro ausente num pleito fica null (o cadastro daquele ano não apurou voto
 * ali, não é zero). A variação % (arredondada, declarado, a 1 casa) só existe
 * quando os dois lados têm valor e a base é positiva.
 */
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
  // Ordena pela força no pleito recente; bairros que sumiram vão para o fim.
  rows.sort(
    (a, b) =>
      (b.votosRecente ?? -1) - (a.votosRecente ?? -1) ||
      (b.votosAnterior ?? -1) - (a.votosAnterior ?? -1) ||
      a.bairro.localeCompare(b.bairro, "pt-BR"),
  );
  return rows;
}

/**
 * Pleitos COMPARÁVEIS ao selecionado no recorte de bairro: mesmo cargo e mesmo
 * turno, em ordem cronológica. Comparar cargos diferentes é proibido nesta
 * base (motivo em `buildMunicipalGrowth`, candidateStats.ts): são corridas
 * diferentes, com outros adversários, regras e eleitorado efetivo. O turno
 * entra pela mesma razão: no 2º turno restam dois nomes na urna.
 */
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

/**
 * O que a seção de bairros pode mostrar para o pleito selecionado: os pleitos
 * comparáveis com recorte e, quando são pelo menos dois, a comparação entre o
 * mais antigo e o mais recente DAQUELE cargo. Com menos de dois, `comparacao`
 * é null, em vez de cair no cargo vizinho. O pleito selecionado não precisa
 * ter recorte próprio: um ano sem cadastro de locais do TSE continua sendo
 * daquele cargo e tem direito à leitura dos anos que têm.
 */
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

/**
 * Ticks "limpos" do eixo Y do gráfico de trajetória (0, 50 mil, 100 mil…).
 * O topo do eixo pode ficar abaixo do máximo da série: o valor exato está no
 * rótulo da barra, o eixo só dá a régua.
 */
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

const integerPt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const decimalPt = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

/**
 * Número compacto pt-BR para rótulos de gráfico ("127,5 mil", "1,2 mi").
 * Arredondamento declarado: 1 casa; o valor exato fica no tooltip e no CSV.
 */
export function formatCompactPt(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${decimalPt.format(value / 1_000_000)} mi`;
  if (abs >= 1_000) return `${decimalPt.format(value / 1_000)} mil`;
  return integerPt.format(value);
}

/** Valor da métrica formatado para a interface (pt-BR). */
export function formatRankingValue(
  metricId: CandidateRankingMetricId,
  value: number,
): string {
  if (metricId === "votos") return integerPt.format(value);
  if (metricId === "votosPorMilEleitores") return decimalPt.format(value);
  return `${decimalPt.format(value)}%`;
}

/** Rótulo do pleito para o dropdown e para títulos de seção. */
export function getContestLabel(contest: CandidateContest): string {
  const turno = contest.round > 1 ? ` · ${contest.round}º turno` : "";
  return `${contest.electionYear} · ${contest.officeName}${turno}`;
}

/**
 * CSV do ranking exibido (createCsv já põe BOM e ponto e vírgula). Decimais
 * com vírgula via formatCsvDecimal, para abrir direto no Excel/LibreOffice em
 * pt-BR.
 */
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
