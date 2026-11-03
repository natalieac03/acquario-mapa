/**
 * Concentração dos votos da candidatura (curva de Pareto).
 * A curva acumulada cobre TODOS os municípios com voto apurado, um ponto por município, do
 * mais votado ao menos votado, inclusive os que ficaram fora da análise de associação por
 * não terem denominador: o total de votos da candidatura é dado apurado e não depende de
 * denominador. Participações e acumulados em % do total do pleito; os cortes (5/10/20 mais
 * votados) e o número de municípios que reúnem metade dos votos são null sem votos.
 * O método vai por extenso no resultado, para o relatório declarar.
 */
import type { ReportDataset } from "../reportDataset.ts";

export type ConcentrationPoint = {
  posicao: number;
  ibgeCode: string;
  nome: string;
  votos: number;
  participacaoPct: number;
  acumuladoPct: number;
};

export type ConcentrationAnalysis = {
  pontos: ConcentrationPoint[];
  municipios: number;
  totalVotos: number;
  top5Pct: number | null;
  top10Pct: number | null;
  top20Pct: number | null;
  municipiosParaMetade: number | null;
  criterio: string;
};

export function buildConcentration(
  dataset: ReportDataset,
): ConcentrationAnalysis {
  const ordenados = [...dataset.municipios].sort(
    (a, b) => b.votos - a.votos || a.nome.localeCompare(b.nome, "pt-BR"),
  );
  const total = ordenados.reduce((soma, municipio) => soma + municipio.votos, 0);
  const pontos: ConcentrationPoint[] = [];
  let acumulado = 0;
  let municipiosParaMetade: number | null = null;
  for (const [indice, municipio] of ordenados.entries()) {
    acumulado += municipio.votos;
    const acumuladoPct = total > 0 ? (acumulado / total) * 100 : 0;
    if (municipiosParaMetade === null && total > 0 && acumuladoPct >= 50) {
      municipiosParaMetade = indice + 1;
    }
    pontos.push({
      posicao: indice + 1,
      ibgeCode: municipio.ibgeCode,
      nome: municipio.nome,
      votos: municipio.votos,
      participacaoPct: total > 0 ? (municipio.votos / total) * 100 : 0,
      acumuladoPct,
    });
  }
  const topPct = (quantos: number) => {
    if (total <= 0 || pontos.length === 0) return null;
    const corte = Math.min(quantos, pontos.length);
    return pontos[corte - 1].acumuladoPct;
  };
  return {
    pontos,
    municipios: pontos.length,
    totalVotos: total,
    top5Pct: topPct(5),
    top10Pct: topPct(10),
    top20Pct: topPct(20),
    municipiosParaMetade: total > 0 ? municipiosParaMetade : null,
    criterio:
      "Municípios ordenados do mais votado ao menos votado; o acumulado é " +
      "sobre a soma dos votos apurados no pleito. Quando o recorte tem menos " +
      "municípios do que o corte pedido, o valor é o acumulado de todos eles.",
  };
}

