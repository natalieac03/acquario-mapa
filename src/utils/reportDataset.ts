/**
 * UNIVERSO DO RELATÓRIO: o conjunto completo que o PDF analisa, refeito do pleito e dos
 * snapshots. O FILTRO DA TELA NÃO LIMITA O RELATÓRIO: `activeViewFilter` entra só em
 * `orderIndicators` (ordena e destaca); `buildReportDataset` não recebe indicatorId,
 * rankingMetric nem estado da interface, e o destaque é null se a seleção não tem dado.
 * - null nunca vira zero: sem válidos apurados o município sai da ANÁLISE (`analiticos`:
 *   correlação, grupos, quadrantes; mesmas referências de `municipios`) e entra nas
 *   `exclusoes` com frase pronta, mas segue no universo de votos (concentração, ranking).
 * - Cada município tem todas as chaves de `indicadores` (null = sem dado); indicador com
 *   menos de `minimoMunicipios` valores é DECLARADO omitido, com motivo, nunca escondido.
 * - O valor vem de `getAnalysisMetricValue` (a conta da aba Análise) com guarda para campo
 *   bruto do eleitorado ausente: sem ela, insumo sem biometria daria "0%" como apuração.
 * - Nada fixado (candidatura, partido, cargo, ano, UF, indicador); ordem estável: mais
 *   votado primeiro, nome desempata; indicadores na ordem do catálogo, destaque à frente.
 */
import type { AnalysisMetricId } from "../types/analysis";
import type {
  CandidateContest,
  StatsElectorateMunicipio,
  StatsIndicatorSource,
} from "../types/candidate/index.ts";
import type { MunicipalityProfile } from "../types/electorate";
import { getAnalysisMetricValue } from "./analysis/index.ts";
import {
  buildStatsProfiles,
  hasSocioeconomicSnapshot,
  hasStatsElectorateField,
  isMunicipalContest,
  PEARSON_MIN_N,
  type StatsElectorateField,
} from "./candidateStats/index.ts";
import {
  getIndicatorMetadata,
  listIndicatorMetadata,
  type IndicatorMetadata,
} from "./reportIndicators.ts";
import type { ReportOmission } from "./reportModel/index.ts";

export type ReportMunicipio = {
  ibgeCode: string;
  nome: string;
  votos: number;
  validos: number;
  percentualValidos: number | null;
  percentualDoPartido: number | null;
  posicaoNoMunicipio: number | null;
  candidaturasComVoto: number;
  participacaoNosVotos: number | null;
  eleitorado: number | null;
  votosPorMilEleitores: number | null;
  indicadores: Record<AnalysisMetricId, number | null>;
};

export type ReportExclusionReason = "sem-percentual-valido";

export type ReportExclusion = {
  ibgeCode: string;
  nome: string;
  votos: number;
  motivo: ReportExclusionReason;
  descricao: string;
};

export type IndicatorAvailability = {
  id: AnalysisMetricId;
  indicator: IndicatorMetadata;
  cobertura: number;
  semValor: number;
  disponivel: boolean;
  motivoIndisponibilidade: string | null;
};

export type ReportCandidatura = {
  nomeUrna: string;
  nomeCompleto: string;
  partido: string;
  numero: string;
  resultado: string;
};

export type ReportDataset = {
  contestId: string;
  candidatura: ReportCandidatura;
  electionYear: number;
  officeCode: number;
  officeName: string;
  round: number;
  municipal: boolean;
  municipios: ReportMunicipio[];
  analiticos: ReportMunicipio[];
  exclusoes: ReportExclusion[];
  votosNoPleito: number;
  votosNosMunicipios: number;
  eleitoradoCoberto: number | null;
  indicadores: IndicatorAvailability[];
  minimoMunicipios: number;
  perfisDisponiveis: boolean;
  socioeconomicoDisponivel: boolean;
};

export type ReportViewFilter = {
  featuredIndicatorId: AnalysisMetricId | null;
};

const CAMPO_BRUTO_EXIGIDO: Partial<
  Record<AnalysisMetricId, StatsElectorateField>
> = {
  biometrics: "biometricsPct",
  disability: "registeredDisability",
  socialName: "socialName",
  electorsPerZone: "zoneCount",
};

function valorDoIndicador(
  profile: MunicipalityProfile | undefined,
  bruto: StatsElectorateMunicipio | undefined,
  id: AnalysisMetricId,
): number | null {
  if (!profile) return null;
  const campo = CAMPO_BRUTO_EXIGIDO[id];
  if (campo && !hasStatsElectorateField(bruto, campo)) return null;
  const valor = getAnalysisMetricValue(profile, id);
  return valor === null || !Number.isFinite(valor) ? null : valor;
}

function votosPorMil(votos: number, eleitorado: number | null): number | null {
  if (eleitorado === null || eleitorado <= 0) return null;
  return (votos / eleitorado) * 1000;
}

type Perfis = ReturnType<typeof buildStatsProfiles>;
type Catalogo = ReturnType<typeof listIndicatorMetadata>;

function linhaDoMunicipio(
  [ibge, municipio]: [string, CandidateContest["municipios"][string]],
  contest: CandidateContest,
  insumos: { profiles: Perfis; source: StatsIndicatorSource; catalogo: Catalogo },
): ReportMunicipio {
  const profile = insumos.profiles?.[ibge];
  const bruto = insumos.source.electorate.municipalities[ibge];
  const eleitorado = profile ? profile.electorate : null;
  const indicadores = {} as Record<AnalysisMetricId, number | null>;
  for (const metadata of insumos.catalogo) {
    indicadores[metadata.id] = valorDoIndicador(profile, bruto, metadata.id);
  }
  return {
    ibgeCode: ibge,
    nome: municipio.nome,
    votos: municipio.votos,
    validos: municipio.validos,
    percentualValidos: municipio.percentualValidos,
    percentualDoPartido: municipio.percentualDoPartido,
    posicaoNoMunicipio: municipio.posicaoNoMunicipio,
    candidaturasComVoto: municipio.candidaturasComVoto,
    participacaoNosVotos:
      contest.votosNoEstado > 0
        ? (municipio.votos / contest.votosNoEstado) * 100
        : null,
    eleitorado,
    votosPorMilEleitores: votosPorMil(municipio.votos, eleitorado),
    indicadores,
  };
}

function exclusaoSemPercentual(linha: ReportMunicipio): ReportExclusion {
  return {
    ibgeCode: linha.ibgeCode,
    nome: linha.nome,
    votos: linha.votos,
    motivo: "sem-percentual-valido",
    descricao:
      "Sem total de votos válidos apurado no município: não existe " +
      "percentual dos válidos para cruzar com os indicadores. Fica fora " +
      "da análise e não entra como zero.",
  };
}

export function buildReportDataset(input: {
  contest: CandidateContest;
  source: StatsIndicatorSource;
}): ReportDataset {
  const { contest, source } = input;
  const profiles = buildStatsProfiles(source);
  const catalogo = listIndicatorMetadata();

  const municipios: ReportMunicipio[] = [];
  const exclusoes: ReportExclusion[] = [];
  let votosNosMunicipios = 0;
  let eleitoradoCoberto = 0;
  let temEleitorado = false;

  for (const entrada of Object.entries(contest.municipios)) {
    const linha = linhaDoMunicipio(entrada, contest, { profiles, source, catalogo });
    if (linha.eleitorado !== null) {
      eleitoradoCoberto += linha.eleitorado;
      temEleitorado = true;
    }
    votosNosMunicipios += linha.votos;
    municipios.push(linha);
    if (linha.percentualValidos === null) exclusoes.push(exclusaoSemPercentual(linha));
  }

  municipios.sort(
    (a, b) => b.votos - a.votos || a.nome.localeCompare(b.nome, "pt-BR"),
  );
  exclusoes.sort(
    (a, b) => b.votos - a.votos || a.nome.localeCompare(b.nome, "pt-BR"),
  );

  const analiticos = municipios.filter(
    (municipio) => municipio.percentualValidos !== null,
  );

  const indicadores = catalogo.map((indicator) =>
    avaliarIndicador(indicator, analiticos, profiles !== null),
  );

  return {
    contestId: contest.id,
    candidatura: {
      nomeUrna: contest.candidatura.nomeUrna,
      nomeCompleto: contest.candidatura.nomeCompleto,
      partido: contest.candidatura.partido,
      numero: contest.candidatura.numero,
      resultado: contest.candidatura.resultado,
    },
    electionYear: contest.electionYear,
    officeCode: contest.officeCode,
    officeName: contest.officeName,
    round: contest.round,
    municipal: isMunicipalContest(contest),
    municipios,
    analiticos,
    exclusoes,
    votosNoPleito: contest.votosNoEstado,
    votosNosMunicipios,
    eleitoradoCoberto: temEleitorado ? eleitoradoCoberto : null,
    indicadores,
    minimoMunicipios: PEARSON_MIN_N,
    perfisDisponiveis: profiles !== null,
    socioeconomicoDisponivel: hasSocioeconomicSnapshot(source),
  };
}

function avaliarIndicador(
  indicator: IndicatorMetadata,
  analiticos: readonly ReportMunicipio[],
  temPerfis: boolean,
): IndicatorAvailability {
  const cobertura = analiticos.filter(
    (municipio) => municipio.indicadores[indicator.id] !== null,
  ).length;
  const semValor = analiticos.length - cobertura;
  const disponivel = cobertura >= PEARSON_MIN_N;
  return {
    id: indicator.id,
    indicator,
    cobertura,
    semValor,
    disponivel,
    motivoIndisponibilidade: disponivel
      ? null
      : motivoIndisponibilidade(indicator, cobertura, analiticos.length, temPerfis),
  };
}

function motivoIndisponibilidade(
  indicator: IndicatorMetadata,
  cobertura: number,
  universo: number,
  temPerfis: boolean,
): string {
  const nome = indicator.metric.label;
  if (!temPerfis) {
    return (
      `${nome}: o snapshot territorial desta instalação ainda não foi ` +
      "gerado. Rode `bash gerar_dados.sh` na raiz do projeto."
    );
  }
  if (universo === 0) {
    return (
      `${nome}: nenhum município do recorte tem percentual dos válidos ` +
      "apurado, então não há base para cruzar com indicador nenhum."
    );
  }
  if (cobertura === 0) {
    return (
      `${nome}: nenhum dos ${universo} municípios do recorte tem valor ` +
      `apurado para este indicador (fonte ${indicator.metric.sourceLabel}).`
    );
  }
  return (
    `${nome}: só ${cobertura} de ${universo} municípios do recorte têm valor ` +
    `apurado, abaixo do mínimo de ${PEARSON_MIN_N} para calcular associação. ` +
    "Com poucos pontos o coeficiente vira ruído de amostra pequena."
  );
}

export function getAvailableIndicators(
  dataset: ReportDataset,
): IndicatorAvailability[] {
  return dataset.indicadores.filter((item) => item.disponivel);
}

export function getUnavailableIndicators(
  dataset: ReportDataset,
): IndicatorAvailability[] {
  return dataset.indicadores.filter((item) => !item.disponivel);
}

export function buildIndicatorOmissions(
  dataset: ReportDataset,
): ReportOmission[] {
  return getUnavailableIndicators(dataset).map((item) => ({
    title: `Cruzamento com ${item.indicator.metric.label}`,
    reason: item.motivoIndisponibilidade ?? "Sem dado suficiente no recorte.",
  }));
}

export function orderIndicators<T extends { id: AnalysisMetricId }>(
  available: readonly T[],
  featuredId: AnalysisMetricId | null,
): T[] {
  const ordem = listIndicatorMetadata().map((item) => item.id);
  const posicao = (id: AnalysisMetricId) => {
    const indice = ordem.indexOf(id);
    return indice === -1 ? ordem.length : indice;
  };
  return [...available].sort((a, b) => {
    if (featuredId !== null) {
      if (a.id === featuredId && b.id !== featuredId) return -1;
      if (b.id === featuredId && a.id !== featuredId) return 1;
    }
    return posicao(a.id) - posicao(b.id);
  });
}

export function getFeaturedIndicator(
  dataset: ReportDataset,
  filter: ReportViewFilter | null,
): IndicatorMetadata | null {
  const id = filter?.featuredIndicatorId ?? null;
  if (id === null) return null;
  const disponivel = getAvailableIndicators(dataset).some(
    (item) => item.id === id,
  );
  return disponivel ? getIndicatorMetadata(id) : null;
}
