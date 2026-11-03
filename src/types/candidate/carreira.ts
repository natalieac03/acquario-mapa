/**
 * Trajetória: gráfico, bairros da capital, Estatísticas (utils/candidateStats/), "Geral".
 * - null = sem voto apurado no pleito ou recorte (ausente, jamais zero); variação
 *   % (1 casa, arredondamento no motor) é null sem base positiva nos dois lados.
 *   Só MunicipalScope.validos usa 0 quando o denominador não veio.
 * - Universos que NUNCA se somam: municipais (Prefeita/Vereadora, TSE 11 e 13,
 *   lidos na régua da cidade) e federais/estaduais; a capital traz dois destaques.
 * - Comparável = mesmo cargo e turno. Bairros comparam por cargo e turno (com um
 *   pleito só a interface diz que não há comparação); setas entre cargos ou turnos
 *   diferentes aparecem marcadas e a interface explica.
 * - Série = linha do tempo de UM recorte ("total" primeiro, "bairro:<chave>",
 *   "ibge:<código>"): eleições diferentes não se somam, lê-se variação. Municípios
 *   alcançados = união (contagem); campanha = ano+cargo (2º turno é a mesma);
 *   melhor votação = maior voto nominal num pleito; votosRecentes = o mais recente.
 */
import type { CandidateContest } from "./dados.ts";

export type TrajectoryPoint = {
  id: string;
  electionYear: number;
  officeCode: number;
  officeName: string;
  officeShort: string;
  round: number;
  resultado: string;
  resultadoLabel: string;
  resultadoShort: string;
  partido: string;
  votos: number;
};

export type BairroRow = {
  bairro: string;
  votos: number;
};

export type BairroComparisonRow = {
  bairro: string;
  votosAnterior: number | null;
  votosRecente: number | null;
  variacaoPct: number | null;
};

export type BairroComparison = {
  anterior: CandidateContest;
  recente: CandidateContest;
  rows: BairroComparisonRow[];
};

export type BairroComparisonScope = {
  officeCode: number;
  round: number;
  officeLabel: string;
  pleitos: CandidateContest[];
  comparacao: BairroComparison | null;
};

export type ContestGroups = {
  municipais: CandidateContest[];
  federaisEstaduais: CandidateContest[];
};

export type CareerBest = {
  contestId: string;
  electionYear: number;
  officeName: string;
  round: number;
  votos: number;
};

export type GrowthComparison = {
  anteriorId: string;
  recenteId: string;
  officeCode: number;
  officeName: string;
  round: number;
  anoAnterior: number;
  anoRecente: number;
  votosAnterior: number;
  votosRecente: number;
  variacaoPct: number;
};

export type CareerOverview = {
  best: CareerBest | null;
  growth: GrowthComparison | null;
  municipiosAlcancados: number;
  campanhas: number;
};

export type MunicipalScope = {
  ibgeCode: string;
  nome: string;
  votos: number;
  validos: number;
  percentualValidos: number | null;
  posicaoNoMunicipio: number | null;
  candidaturasComVoto: number;
};

export type CandidateMunicipioDestaque = {
  contestId: string;
  electionYear: number;
  officeCode: number;
  officeName: string;
  officeShort: string;
  round: number;
  municipal: boolean;
  votos: number;
  percentualValidos: number | null;
  posicaoNoMunicipio: number | null;
  candidaturasComVoto: number;
};

export type GrowthPoint = {
  contestId: string;
  electionYear: number;
  officeCode: number;
  officeName: string;
  officeShort: string;
  round: number;
  votos: number | null;
};

export type GrowthArrow = {
  deContestId: string;
  paraContestId: string;
  anoDe: number;
  anoPara: number;
  votosDe: number | null;
  votosPara: number | null;
  variacaoPct: number | null;
  comparavel: boolean;
};

export type GrowthSeries = {
  id: string;
  label: string;
  points: GrowthPoint[];
  arrows: GrowthArrow[];
  variacaoTotalPct: number | null;
  variacaoTotalComparavel: boolean;
};

export type GrowthOption = {
  id: string;
  label: string;
  votosRecentes: number;
};

export type GrowthGroupId = "municipais" | "federaisEstaduais";

export type GrowthModel = {
  grupo: GrowthGroupId;
  pleitos: GrowthPoint[];
  series: GrowthSeries[];
  breakdownLabel: string;
  options: GrowthOption[];
  temCargosDiferentes: boolean;
};
