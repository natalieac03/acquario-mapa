/**
 * Camada "candidato" do mapa: o coroplético do desempenho DELA, no pleito e na
 * métrica do painel da aba da candidata (o MESMO par de controles). O universo
 * são os municípios da malha do mapa. Dois cinzas distintos:
 * - foraDaDisputa: pleito MUNICIPAL (prefeita/vereadora) existiu em UMA cidade; as
 *   demais ficam fora da disputa, do ranking e da escala (votos null).
 * - semDenominador: no pleito ESTADUAL/FEDERAL município ausente é ZERO voto de
 *   verdade; o que falta é o denominador, e a taxa fica null, cinza, fora da
 *   escala (band null, nunca a faixa mais baixa), jamais 0.
 * - Sem o snapshot do eleitorado não há taxa por 1.000 eleitores (sobre o
 *   ELEITORADO APTO, não a população): cai em votos absolutos e a legenda diz.
 * - Com menos de dois municípios com valor não há quintil: as cinco faixas viram
 *   uma leitura só e ficam todas ativas (faixa herdada apagaria a única cidade).
 * - officeLabel traz o cargo flexionado, como no painel.
 */
import type { AnalysisBand } from "../analysis";
import type { MunicipalScope } from "./carreira.ts";
import type { CandidateContest, CandidateRankingMetric, CandidateRankingMetricId } from "./dados.ts";

export type CandidateLayerMunicipio = {
  ibgeCode: string;
  name: string;
};

export type CandidateLayerState = {
  contestId: string;
  metricId: CandidateRankingMetricId;
  activeBands: AnalysisBand[];
};

export type CandidateLayerStatus =
  | "medido"
  | "semDenominador"
  | "foraDaDisputa";

export type CandidateLayerItem = {
  ibgeCode: string;
  nome: string;
  votos: number | null;
  value: number | null;
  band: AnalysisBand | null;
  eleitorado: number | null;
  status: CandidateLayerStatus;
  rank: number | null;
};

export type CandidateLayerModel = {
  contest: CandidateContest;
  contestLabel: string;
  officeLabel: string;
  metric: CandidateRankingMetric;
  metricId: CandidateRankingMetricId;
  eleitoradoPendente: boolean;
  escopoMunicipal: MunicipalScope | null;
  escalaPorQuantil: boolean;
  thresholds: number[];
  bandCounts: number[];
  activeBands: AnalysisBand[];
  allItems: CandidateLayerItem[];
  medidosCount: number;
  semDenominadorCount: number;
  foraDaDisputaCount: number;
  denominadorNota: string | null;
};
