/**
 * Métricas territoriais determinísticas da aba Oportunidades: só aritmética sobre
 * dado apurado do TSE, conferível à mão linha a linha (modelo, inferência e
 * clusterização ficam fora de propósito). `null` = o dado não existe, nunca zero:
 * sem denominador o território fica fora de taxa, lift e ranking.
 * - taxa = votos/válidos (mesmo cargo e turno, sem brancos e nulos); votosPorMil
 *   sobre o eleitorado apto; lift = taxaSuavizada / referência (estado ou
 *   conjunto); concentração sobre o total do candidato; hhi em 0–10000.
 * - Suavização beta: strength = votos "médios" somados antes da taxa, para 3 de 7
 *   válidos (43%) não virar a maior oportunidade. Estimada pelo método dos
 *   momentos, cai no valor fixo se a distribuição não sustenta; maxStrength é
 *   escolha explícita (500 deixa a um município de 1.000 válidos dois terços do
 *   peso próprio; revisar com dado real). origin e capped vão para a tela.
 * - votosSomados (soma por município) precisa bater com votosNoEstado.
 */
export type LiftReferenceId = "estado" | "conjunto";

export type SmoothingConfig = {
  strength: number;
  estimateFromData: boolean;
  maxStrength: number;
};

export type BetaPrior = {
  alpha: number;
  beta: number;
  strength: number;
  mean: number;
  origin: "estimado" | "configurado";
  capped: boolean;
};

export type TerritoryMetrics = {
  ibgeCode: string;
  nome: string;
  votos: number;
  validos: number;
  taxa: number | null;
  taxaSuavizada: number | null;
  votosPorMil: number | null;
  lift: number | null;
  participacaoNoBloco: number | null;
  concentracao: number;
  posicaoNoMunicipio: number | null;
  eleitorado: number | null;
};

export type ConcentrationSummary = {
  top5: number;
  top10: number;
  top20: number;
  hhi: number;
  territoriosParaMetade: number;
};

export type ContestMetrics = {
  contestId: string;
  electionYear: number;
  officeCode: number;
  officeName: string;
  round: number;
  votosNoEstado: number;
  votosSomados: number;
  validosSomados: number;
  taxaReferencia: number | null;
  prior: BetaPrior;
  concentracao: ConcentrationSummary;
  territorios: TerritoryMetrics[];
  territoriosSemDenominador: number;
};

export type OpportunityRankingMetricId =
  | "taxaSuavizada"
  | "lift"
  | "votosPorMil"
  | "participacaoNoBloco"
  | "votos";

export type OpportunityRankingRow = TerritoryMetrics & {
  posicao: number;
  valor: number;
};
