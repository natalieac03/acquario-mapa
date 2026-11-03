/**
 * Cruzamentos da versão RESUMIDA: os capítulos escolhidos em blocos compactos (gráfico,
 * leitura, limitação), numa seção só com um subtítulo por indicador; cada um ocupa pouco
 * mais de meia página, então dois dividem a folha. O subtítulo carrega a classificação
 * (sem ela repetiria o título do gráfico logo abaixo).
 * A tabela dos vinte indicadores diz quais ganharam capítulo e começa em folha nova para
 * caber INTEIRA: partida ao meio, deixa de provar que nenhum indicador sumiu.
 */
import { formatInteger } from "../electorate.ts";
import type { IndicatorAnalysis, ReportAnalysis } from "../reportAnalysis/index.ts";
import type { ReportDataset } from "../reportDataset.ts";
import type { ReportBlock, ReportChart, ReportSection, ReportTable } from "../reportModel/index.ts";
import { contarMunicipios, fonteDoIndicador } from "./apoio.ts";
import { tabelaComparativa } from "./comparativo.ts";
import { paresDoIndicador, pontosDaDispersao } from "./indicador.ts";

function graficoCompacto(item: IndicatorAnalysis, reportDataset: ReportDataset): ReportChart {
  const indicator = item.indicator;
  const metric = indicator.metric;
  const disponibilidade = reportDataset.indicadores.find(
    (candidato) => candidato.id === indicator.id,
  );
  const semValor = disponibilidade?.semValor ?? item.correlacao.semPar;
  return {
    id: `resumido-dispersao-${indicator.id}`,
    title: `Percentual dos válidos por ${metric.label.toLowerCase()}`,
    subtitle:
      `Um ponto por município · ${contarMunicipios(item.correlacao.n)} no cruzamento · ` +
      `${indicator.logScale ? "eixo do indicador em escala logarítmica" : "eixo do indicador em escala linear"} · ` +
      `indicador de ${metric.referenceYear}, votação de ${reportDataset.electionYear}`,
    legend: [
      { label: "município (tamanho do ponto = eleitorado)", kind: "ponto", step: 0 },
      { label: "reta de tendência (mínimos quadrados)", kind: "linha", step: 2 },
    ],
    description:
      "Cada ponto é um município: a horizontal é o valor do indicador, a vertical é o percentual dos válidos e o tamanho é o eleitorado. " +
      "A reta é a tendência do conjunto, não uma previsão para nenhum município.",
    semDado: {
      count: semValor,
      label: `municípios com percentual dos válidos apurado, mas sem valor de ${metric.label.toLowerCase()}`,
    },
    source: fonteDoIndicador(indicator),
    plotHeight: 46,
    spec: {
      kind: "dispersao",
      points: pontosDaDispersao(paresDoIndicador(reportDataset, indicator)),
      tendencia: !item.correlacao.amostraInsuficiente,
      x: {
        label: metric.label,
        unit: metric.unit,
        scale: indicator.logScale ? "log10" : "linear",
        decimals: metric.valueFormat === "integer" ? 0 : 1,
      },
      y: { label: "Percentual dos válidos", unit: "%", decimals: 1 },
    },
  };
}

function blocosDoCapituloCompacto(item: IndicatorAnalysis, reportDataset: ReportDataset): ReportBlock[] {
  return [
    {
      kind: "subtitulo",
      text: `${item.indicator.metric.label} — ${item.classificacao.label}${item.destaque ? " · selecionado na tela" : ""}`,
    },
    { kind: "grafico", chart: graficoCompacto(item, reportDataset) },
    { kind: "paragrafo", text: item.interpretacao },
    {
      kind: "aviso",
      title: "Limitação metodológica",
      text: item.indicator.limitation,
    },
  ];
}

export function secaoCruzamentosResumida(input: {
  selecionados: readonly IndicatorAnalysis[];
  reportDataset: ReportDataset;
  criterio: string;
}): ReportSection {
  const { selecionados, reportDataset } = input;
  return {
    id: "cruzamentos-resumido",
    title: "Cruzamentos com capítulo próprio",
    subtitle:
      "Um gráfico, uma leitura e a limitação de cada indicador escolhido pela régua declarada abaixo.",
    startsNewPage: false,
    blocks: [
      { kind: "paragrafo", text: input.criterio, tone: "suave" },
      ...selecionados.flatMap((item) => blocosDoCapituloCompacto(item, reportDataset)),
    ],
  };
}

export function secaoComparativaResumida(input: {
  analysis: ReportAnalysis;
  reportDataset: ReportDataset;
  selecionados: readonly IndicatorAnalysis[];
}): ReportSection {
  const { analysis, reportDataset, selecionados } = input;
  const base = tabelaComparativa(analysis, reportDataset);
  const foraDoCapitulo = analysis.indicadores.length - selecionados.length;
  const nomes = selecionados
    .map((item) => item.indicator.metric.label)
    .join(", ");
  const tabela: ReportTable = {
    ...base,
    subtitle: `${base.subtitle} · a tabela é a mesma da versão completa, com todas as linhas`,
    notes: [
      ...(base.notes ?? []),
      selecionados.length === 0
        ? "Nenhum indicador ganhou capítulo próprio nesta versão."
        : `Ganharam capítulo próprio nesta versão resumida: ${nomes}.`,
      foraDoCapitulo <= 0
        ? "Todos os indicadores analisados têm capítulo nesta versão."
        : `Os outros ${formatInteger(foraDoCapitulo)} indicadores analisados aparecem nesta tabela e têm capítulo inteiro na versão completa do relatório.`,
    ],
  };
  return {
    id: "resumo-comparativo",
    title: "Resumo comparativo",
    subtitle:
      "Uma linha por indicador analisado, na mesma régua — inclusive os que não ganharam capítulo nesta versão.",
    startsNewPage: true,
    blocks: [{ kind: "tabela", table: tabela }],
  };
}
