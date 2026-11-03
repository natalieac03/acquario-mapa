/**
 * Resumo comparativo: uma linha por indicador e os pequenos múltiplos.
 * - A tabela é a mesma nas duas versões: prova que a régua da resumida não escondeu nenhum
 *   indicador, todos com o mesmo coeficiente e o mesmo número de municípios. Direção e
 *   coeficiente ficam em colunas separadas: numa célula só, cada linha quebraria em duas e
 *   a tabela estouraria a página.
 * - Painéis distribuídos por igual entre os gráficos, não empacotados até o teto: com 20
 *   indicadores, de 6 em 6 sobraria um gráfico de dois painéis. Os pequenos múltiplos
 *   começam em página nova.
 */
import { formatInteger } from "../electorate.ts";
import { formatAssociationCoefficient, type IndicatorAnalysis, type ReportAnalysis } from "../reportAnalysis/index.ts";
import type { ReportDataset } from "../reportDataset.ts";
import { REPORT_MISSING_TEXT, type ReportBlock, type ReportPanel, type ReportSection, type ReportTable } from "../reportModel/index.ts";
import { MAX_PAINEIS, contarMunicipios } from "./apoio.ts";
import { paresDoIndicador, pontosDaDispersao } from "./indicador.ts";

export function tabelaComparativa(
  analysis: ReportAnalysis,
  reportDataset: ReportDataset,
): ReportTable {
  return {
    id: "comparativo",
    title: "Todos os indicadores lado a lado",
    subtitle: `Uma linha por indicador com dado suficiente · ${contarMunicipios(reportDataset.analiticos.length)} no universo analítico`,
    columns: [
      { header: "Indicador", format: "texto" },
      { header: "Associação observada", format: "texto" },
      { header: "Intensidade (Spearman)", format: "texto" },
      { header: "Municípios analisados", format: "inteiro" },
      { header: "Ano", format: "numero" },
    ],
    rows: analysis.indicadores.map((item) => [
      item.indicator.metric.label,
      item.classificacao.coeficiente === null
        ? REPORT_MISSING_TEXT
        : item.classificacao.direction,
      item.classificacao.coeficiente === null
        ? REPORT_MISSING_TEXT
        : `${
            item.classificacao.direction === "sem associação clara"
              ? "abaixo do corte"
              : item.classificacao.strength
          } · ${formatAssociationCoefficient(item.classificacao.coeficiente)}`,
      item.correlacao.n,
      item.indicator.metric.referenceYear,
    ]),
    notes: [
      "A coluna de intensidade traz o coeficiente de Spearman entre os municípios analisados.",
      analysis.indicadores[0]?.classificacao.criterio ??
        "Sem indicador com dado suficiente neste recorte.",
      "A ordem é a do relatório: o indicador em destaque vem primeiro, os demais seguem a ordem do catálogo.",
      ...analysis.ressalvas,
    ],
    source: {
      label: "Cruzamento entre os dados do TSE e os indicadores territoriais",
      detail: `Eleição de ${reportDataset.electionYear}`,
    },
  };
}

function painelEmMiniatura(item: IndicatorAnalysis, reportDataset: ReportDataset): ReportPanel {
  return {
    title: item.indicator.metric.shortLabel,
    subtitle: `${item.classificacao.label} · n = ${formatInteger(item.correlacao.n)}`,
    semDado: reportDataset.analiticos.length - item.correlacao.n,
    spec: {
      kind: "dispersaoMini",
      points: pontosDaDispersao(
        paresDoIndicador(reportDataset, item.indicator),
      ).map((ponto) => ({ ...ponto, callout: false })),
      x: {
        label: item.indicator.metric.shortLabel,
        unit: item.indicator.metric.unit,
        scale: item.indicator.logScale ? "log10" : "linear",
      },
      y: { label: "% dos válidos", unit: "%" },
    },
  };
}

function graficoEmMiniatura(paineis: ReportPanel[], parte: number, partes: number): ReportBlock {
  return {
    kind: "grafico",
    chart: {
      id: `comparativo-multiplos-${parte}`,
      title:
        partes > 1
          ? `Cada cruzamento em miniatura (${parte} de ${partes})`
          : "Cada cruzamento em miniatura",
      subtitle:
        "Mesmo eixo vertical em todos os painéis: percentual dos votos válidos. O eixo horizontal é o do próprio indicador, com a escala que ele pede.",
      legend: [
        { label: "município", kind: "ponto", step: 0 },
        { label: "reta de tendência", kind: "linha", step: 2 },
      ],
      description:
        "Os painéis servem para comparar a FORMA das nuvens — inclinação e dispersão —, não para ler valores: cada capítulo traz o gráfico grande do seu indicador, com escala rotulada.",
      spec: { kind: "multiplos", panels: paineis, colunas: 3 },
    },
  };
}

function graficosEmMiniatura(analysis: ReportAnalysis, reportDataset: ReportDataset): ReportBlock[] {
  const total = analysis.indicadores.length;
  const partes = Math.max(1, Math.ceil(total / MAX_PAINEIS));
  const porParte = Math.ceil(total / partes);
  const blocks: ReportBlock[] = [];
  for (let inicio = 0; inicio < total; inicio += porParte) {
    const bloco = analysis.indicadores.slice(inicio, inicio + porParte);
    const paineis = bloco.map((item) => painelEmMiniatura(item, reportDataset));
    blocks.push(graficoEmMiniatura(paineis, Math.floor(inicio / porParte) + 1, partes));
  }
  return blocks;
}

export function secoesComparativo(
  analysis: ReportAnalysis,
  reportDataset: ReportDataset,
): ReportSection[] {
  return [
    {
      id: "resumo-comparativo",
      title: "Resumo comparativo",
      subtitle:
        "O que cada indicador mostrou, na mesma régua, para leitura de uma página só.",
      startsNewPage: true,
      blocks: [{ kind: "tabela", table: tabelaComparativa(analysis, reportDataset) }],
    },
    {
      id: "resumo-comparativo-graficos",
      title: "Todos os cruzamentos em miniatura",
      subtitle:
        "A mesma nuvem de cada capítulo, em escala reduzida, para comparar formas — a leitura de valores é a do gráfico grande.",
      startsNewPage: true,
      blocks: graficosEmMiniatura(analysis, reportDataset),
    },
  ];
}

