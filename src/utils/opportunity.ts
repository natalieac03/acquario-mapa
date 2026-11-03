/**
 * Métricas territoriais da aba Oportunidades. Puro (sem React, fetch nem estado): snapshot
 * da candidatura + índice de eleitorado -> métricas por território, conferíveis na mão.
 * NÃO estima, classifica, agrupa nem prevê: é a base conferida da inferência que vem depois.
 * - Suavização beta: (votos + alpha) / (validos + alpha + beta); strength 50 = ~50 válidos
 *   para a taxa pesar como a média (escolha, num lugar só, reportada na tela). Prior pelo
 *   método dos momentos; com < 10 territórios ou variância fora da faixa de uma beta cai
 *   no configurado e DIZ que caiu. Variância "nula" é relativa (1e-9 da máxima).
 * - Lift usa a taxa SUAVIZADA (senão o minúsculo volta ao topo); lift contra um conjunto
 *   responde "acima dos pares?" e a referência aparece junto. Votos por mil sobre o
 *   ELEITORADO apto, não os válidos. HHI em 0-10000. votosSomados sai separado de
 *   votosNoEstado: divergência é defeito de agregação e tem de aparecer.
 * - Sem denominador, null; ranking exclui sem valor (nunca zero no fim), desempata por
 *   votos e depois nome.
 */
import type { CandidateContest, ElectorateIndex } from "../types/candidate/index.ts";
import type {
  BetaPrior,
  ConcentrationSummary,
  ContestMetrics,
  LiftReferenceId,
  OpportunityRankingMetricId,
  OpportunityRankingRow,
  SmoothingConfig,
  TerritoryMetrics,
} from "../types/opportunity";

export const SUAVIZACAO_PADRAO: SmoothingConfig = {
  strength: 50,
  estimateFromData: true,
  maxStrength: 500,
};

function dividir(numerador: number, denominador: number): number | null {
  if (!Number.isFinite(denominador) || denominador <= 0) return null;
  const valor = numerador / denominador;
  return Number.isFinite(valor) ? valor : null;
}

export function estimateBetaPrior(
  taxas: number[],
  config: SmoothingConfig = SUAVIZACAO_PADRAO,
): BetaPrior {
  const validas = taxas.filter(
    (taxa) => Number.isFinite(taxa) && taxa >= 0 && taxa <= 1,
  );
  const fallback = (media: number): BetaPrior => {
    const seguro = Number.isFinite(media) && media > 0 && media < 1 ? media : 0.5;
    return {
      alpha: seguro * config.strength,
      beta: (1 - seguro) * config.strength,
      strength: config.strength,
      mean: seguro,
      origin: "configurado",
      capped: false,
    };
  };

  if (validas.length === 0) return fallback(0.5);

  const media = validas.reduce((soma, taxa) => soma + taxa, 0) / validas.length;

  if (!config.estimateFromData || validas.length < 10) return fallback(media);

  const variancia =
    validas.reduce((soma, taxa) => soma + (taxa - media) ** 2, 0) /
    (validas.length - 1);

  const maxima = media * (1 - media);

  if (variancia <= maxima * 1e-9 || variancia >= maxima) return fallback(media);

  const forca = maxima / variancia - 1;
  if (!Number.isFinite(forca) || forca <= 0) return fallback(media);

  const limitada = Math.min(forca, config.maxStrength);
  return {
    alpha: media * limitada,
    beta: (1 - media) * limitada,
    strength: limitada,
    mean: media,
    origin: "estimado",
    capped: limitada < forca,
  };
}

export function smoothRate(
  votos: number,
  validos: number,
  prior: BetaPrior,
): number | null {
  if (!Number.isFinite(validos) || validos <= 0) return null;
  return dividir(votos + prior.alpha, validos + prior.alpha + prior.beta);
}

export function summarizeConcentration(
  votosPorTerritorio: number[],
  totalNoEstado: number,
): ConcentrationSummary {
  const ordenados = [...votosPorTerritorio]
    .filter((votos) => Number.isFinite(votos) && votos > 0)
    .sort((a, b) => b - a);

  const total = totalNoEstado > 0 ? totalNoEstado : 0;
  const fatia = (n: number): number => {
    if (total <= 0) return 0;
    const soma = ordenados.slice(0, n).reduce((acc, votos) => acc + votos, 0);
    return soma / total;
  };

  const hhi =
    total > 0
      ? ordenados.reduce((acc, votos) => acc + (votos / total) * (votos / total), 0) *
        10000
      : 0;

  let acumulado = 0;
  let territoriosParaMetade = 0;
  for (const votos of ordenados) {
    if (total <= 0) break;
    acumulado += votos;
    territoriosParaMetade += 1;
    if (acumulado / total >= 0.5) break;
  }

  return {
    top5: fatia(5),
    top10: fatia(10),
    top20: fatia(20),
    hhi,
    territoriosParaMetade,
  };
}

type Entrada = [string, CandidateContest["municipios"][string]];

function metricasDoTerritorio(
  [ibgeCode, municipio]: Entrada,
  contest: CandidateContest,
  eleitorado: ElectorateIndex,
  referencia: { prior: ReturnType<typeof estimateBetaPrior>; taxaReferencia: number | null },
): TerritoryMetrics {
  const { prior, taxaReferencia } = referencia;
  const taxa = dividir(municipio.votos, municipio.validos);
  const taxaSuavizada = smoothRate(municipio.votos, municipio.validos, prior);
  const aptos = eleitorado?.[ibgeCode] ?? null;

  return {
    ibgeCode,
    nome: municipio.nome,
    votos: municipio.votos,
    validos: municipio.validos,
    taxa,
    taxaSuavizada,
    votosPorMil:
      aptos !== null && aptos > 0 ? (municipio.votos / aptos) * 1000 : null,
    lift:
      taxaSuavizada !== null && taxaReferencia !== null && taxaReferencia > 0
        ? taxaSuavizada / taxaReferencia
        : null,
    participacaoNoBloco:
      municipio.percentualDoPartido !== null
        ? municipio.percentualDoPartido / 100
        : null,
    concentracao:
      contest.votosNoEstado > 0 ? municipio.votos / contest.votosNoEstado : 0,
    posicaoNoMunicipio: municipio.posicaoNoMunicipio,
    eleitorado: aptos,
  };
}

export function buildContestMetrics(
  contest: CandidateContest,
  eleitorado: ElectorateIndex,
  config: SmoothingConfig = SUAVIZACAO_PADRAO,
): ContestMetrics {
  const entradas = Object.entries(contest.municipios);

  let votosSomados = 0;
  let validosSomados = 0;
  const taxasObservadas: number[] = [];

  for (const [, municipio] of entradas) {
    votosSomados += municipio.votos;
    if (municipio.validos > 0) {
      validosSomados += municipio.validos;
      taxasObservadas.push(municipio.votos / municipio.validos);
    }
  }

  const prior = estimateBetaPrior(taxasObservadas, config);
  const taxaReferencia = dividir(votosSomados, validosSomados);

  const territorios: TerritoryMetrics[] = entradas.map((entrada) =>
    metricasDoTerritorio(entrada, contest, eleitorado, { prior, taxaReferencia }),
  );

  return {
    contestId: contest.id,
    electionYear: contest.electionYear,
    officeCode: contest.officeCode,
    officeName: contest.officeName,
    round: contest.round,
    votosNoEstado: contest.votosNoEstado,
    votosSomados,
    validosSomados,
    taxaReferencia,
    prior,
    concentracao: summarizeConcentration(
      territorios.map((territorio) => territorio.votos),
      contest.votosNoEstado,
    ),
    territorios,
    territoriosSemDenominador: territorios.filter(
      (territorio) => territorio.taxa === null,
    ).length,
  };
}

export function liftAgainst(
  territorios: TerritoryMetrics[],
  referencia: LiftReferenceId,
  metricas: ContestMetrics,
): Map<string, number | null> {
  const base =
    referencia === "estado"
      ? metricas.taxaReferencia
      : (() => {
          const votos = territorios.reduce((soma, t) => soma + t.votos, 0);
          const validos = territorios.reduce((soma, t) => soma + t.validos, 0);
          return dividir(votos, validos);
        })();

  const resultado = new Map<string, number | null>();
  for (const territorio of territorios) {
    resultado.set(
      territorio.ibgeCode,
      territorio.taxaSuavizada !== null && base !== null && base > 0
        ? territorio.taxaSuavizada / base
        : null,
    );
  }
  return resultado;
}

const VALOR_DA_METRICA: Record<
  OpportunityRankingMetricId,
  (territorio: TerritoryMetrics) => number | null
> = {
  taxaSuavizada: (t) => t.taxaSuavizada,
  lift: (t) => t.lift,
  votosPorMil: (t) => t.votosPorMil,
  participacaoNoBloco: (t) => t.participacaoNoBloco,
  votos: (t) => t.votos,
};

export function rankTerritories(
  metricas: ContestMetrics,
  metricId: OpportunityRankingMetricId,
  opcoes: { minimoDeValidos?: number } = {},
): OpportunityRankingRow[] {
  const minimo = opcoes.minimoDeValidos ?? 0;
  const extrair = VALOR_DA_METRICA[metricId];

  return metricas.territorios
    .filter((territorio) => territorio.validos >= minimo)
    .map((territorio) => ({ territorio, valor: extrair(territorio) }))
    .filter(
      (item): item is { territorio: TerritoryMetrics; valor: number } =>
        item.valor !== null && Number.isFinite(item.valor),
    )
    .sort(
      (a, b) =>
        b.valor - a.valor ||
        b.territorio.votos - a.territorio.votos ||
        a.territorio.nome.localeCompare(b.territorio.nome, "pt-BR"),
    )
    .map((item, indice) => ({
      ...item.territorio,
      valor: item.valor,
      posicao: indice + 1,
    }));
}
