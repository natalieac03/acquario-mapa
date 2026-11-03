/**
 * Comparação de dois grupos de municípios pelo corte do indicador.
 * CRITÉRIO DO CORTE: a MEDIANA do indicador entre os municípios analisados. Mediana e não
 * média porque metade do catálogo é contagem assimétrica (eleitorado, população, PIB per
 * capita), em que "acima da média" viria com meia dúzia de cidades. Município com valor
 * EXATAMENTE igual à mediana entra no grupo "igual ou acima": com taxas arredondadas a uma
 * casa, o empate na mediana é comum.
 * Por grupo: mediana do % dos válidos (null com grupo vazio), desvio amostral e IQR, votos
 * e eleitorado somados (null sem snapshot). A diferença publicada é a mediana do grupo
 * "igual ou acima" menos a do "abaixo", em pontos percentuais; o critério vai por extenso.
 */
import type { ReportMunicipio } from "../reportDataset.ts";
import type { IndicatorMetadata } from "../reportIndicators.ts";
import { mediana } from "../stats.ts";
import { amplitudeInterquartil, desvioPadrao, media } from "./estatistica.ts";
import type { Par } from "./indicador.ts";

export type GroupId = "abaixo" | "igualOuAcima";

export type GroupStats = {
  id: GroupId;
  label: string;
  municipios: number;
  medianaPctValidos: number | null;
  mediaPctValidos: number | null;
  desvioPadraoPctValidos: number | null;
  amplitudeInterquartilPctValidos: number | null;
  eleitoradoCoberto: number | null;
  votos: number;
};

export type GroupComparison = {
  criterio: string;
  corte: number;
  grupos: GroupStats[];
  diferencaMediana: number | null;
  diferencaMedia: number | null;
};

const CRITERIO_GRUPOS =
  "Corte pela mediana do indicador entre os municípios analisados; " +
  "município com valor igual à mediana entra no grupo “igual ou acima”.";

function estatisticasDoGrupo(
  id: GroupId,
  label: string,
  municipios: readonly ReportMunicipio[],
): GroupStats {
  const percentuais = municipios.map(
    (municipio) => municipio.percentualValidos as number,
  );
  const comEleitorado = municipios.filter(
    (municipio) => municipio.eleitorado !== null,
  );
  return {
    id,
    label,
    municipios: municipios.length,
    medianaPctValidos: mediana(percentuais),
    mediaPctValidos: media(percentuais),
    desvioPadraoPctValidos: desvioPadrao(percentuais),
    amplitudeInterquartilPctValidos: amplitudeInterquartil(percentuais),
    eleitoradoCoberto:
      comEleitorado.length === 0
        ? null
        : comEleitorado.reduce(
            (total, municipio) => total + (municipio.eleitorado as number),
            0,
          ),
    votos: municipios.reduce((total, municipio) => total + municipio.votos, 0),
  };
}

export function compararGrupos(
  pares: readonly Par[],
  indicator: IndicatorMetadata,
): GroupComparison | null {
  const corte = mediana(pares.map((par) => par.valor));
  if (corte === null) return null;
  const nome = indicator.metric.label;
  const acima = pares
    .filter((par) => par.valor >= corte)
    .map((par) => par.municipio);
  const abaixo = pares
    .filter((par) => par.valor < corte)
    .map((par) => par.municipio);
  const grupos = [
    estatisticasDoGrupo(
      "igualOuAcima",
      `Municípios com ${nome} igual ou acima da mediana`,
      acima,
    ),
    estatisticasDoGrupo(
      "abaixo",
      `Municípios com ${nome} abaixo da mediana`,
      abaixo,
    ),
  ];
  const diferenca = (a: number | null, b: number | null) =>
    a === null || b === null ? null : a - b;
  return {
    criterio: CRITERIO_GRUPOS,
    corte,
    grupos,
    diferencaMediana: diferenca(
      grupos[0].medianaPctValidos,
      grupos[1].medianaPctValidos,
    ),
    diferencaMedia: diferenca(
      grupos[0].mediaPctValidos,
      grupos[1].mediaPctValidos,
    ),
  };
}
