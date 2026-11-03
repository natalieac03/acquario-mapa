/**
 * Tipos do cruzamento de indicadores municipais com o voto da candidata (janela
 * Estatísticas e relatório), sobre um subconjunto das métricas da Análise.
 * - Insumos estruturais e mínimos. No eleitorado só name, electorate e gender são
 *   obrigatórios; campo ausente (ou zoneCount 0) tira da análise o indicador que
 *   depende dele, nunca vale zero. O socioeconômico do IBGE é opcional: a janela
 *   passa três snapshots, o relatório os quatro (renda, população e urbanização
 *   no PDF); sem ele esses indicadores ficam fora em vez de zerados.
 * - Eleitorado total usa log10 no scatter e no Pearson (logScale), e a interface
 *   declara; o tooltip e o CSV mostram o valor bruto. Y = % dos válidos dela.
 * - Municípios sem indicador ou sem % dos válidos ficam FORA do gráfico, contados.
 *   Pearson é null sem amostra ou variância; com n < 10 a correlação não aparece.
 */
import type { AnalysisMetricId } from "../analysis";
import type { GenderCounts } from "../electorate";
import type { MunicipalityAgeStructure } from "../ageStructure";
import type { MunicipalityLiteracy } from "../literacy";
import type { MunicipalitySocioeconomicValues } from "../socioeconomic";

export type StatsIndicatorId = Extract<
  AnalysisMetricId,
  | "female"
  | "literacyRate15Plus"
  | "share60Plus"
  | "electoralPenetration"
  | "electorate"
>;

export type StatsIndicator = {
  id: StatsIndicatorId;
  label: string;
  shortLabel: string;
  description: string;
  unit: string;
  logScale: boolean;
};

export type StatsElectorateMunicipio = {
  name: string;
  electorate: number;
  gender: GenderCounts;
  zoneCount?: number;
  biometricsPct?: number;
  registeredDisability?: number;
  socialName?: number;
};

export type StatsSocioeconomicSource = {
  metadata: { status?: string };
  municipalities: Record<string, { values: MunicipalitySocioeconomicValues }>;
};

export type StatsIndicatorSource = {
  electorate: {
    metadata: { status?: string };
    municipalities: Record<string, StatsElectorateMunicipio>;
  };
  age: {
    metadata: { status?: string };
    municipalities: Record<string, MunicipalityAgeStructure>;
  };
  literacy: {
    metadata: { status?: string };
    municipalities: Record<string, MunicipalityLiteracy>;
  };
  socioeconomic?: StatsSocioeconomicSource;
};

export type ScatterPoint = {
  ibgeCode: string;
  nome: string;
  x: number;
  indicadorValor: number;
  y: number;
  votos: number;
};

export type ScatterModel = {
  indicator: StatsIndicator;
  points: ScatterPoint[];
  semIndicador: number;
  semPercentual: number;
  pearson: number | null;
  amostraInsuficiente: boolean;
};
