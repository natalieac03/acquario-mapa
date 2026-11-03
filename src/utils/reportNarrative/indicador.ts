/**
 * Capítulo de um indicador no PDF: descrição, ficha, dispersão e leitura (o começo fixo de
 * todo capítulo), depois ressalvas e os blocos altos.
 * - Dispersão com rótulo direto só nos poucos extremos. Caixa só com pelo menos oito
 *   municípios por lado: com menos, sugeriria dispersão que a amostra não sustenta, e o
 *   gráfico vira barras com as duas medianas.
 * - Municípios de destaque: os que se afastam da tendência ou, sem eles, os extremos.
 * - Ordem de diagramação: ressalvas logo depois da leitura e os blocos altos (grupos,
 *   tabela, quadrantes) do menor para o maior, para a quebra de página cair sempre ENTRE
 *   dois blocos inteiros. A matriz de quadrantes acompanha só o indicador em DESTAQUE e
 *   fecha o capítulo (é o bloco mais alto do documento).
 * - Sem bloco de fonte no fim do capítulo: cada gráfico e cada tabela já imprime a sua
 *   procedência.
 */
import { formatDecimal, formatPercent } from "../electorate.ts";
import type { IndicatorAnalysis } from "../reportAnalysis/index.ts";
import type { ReportDataset, ReportMunicipio } from "../reportDataset.ts";
import type { IndicatorMetadata } from "../reportIndicators.ts";
import { columnFormatFromMetric, columnHeaderWithUnit, type ReportBarItem, type ReportBlock, type ReportBoxSeries, type ReportChart, type ReportScatterPoint, type ReportSection, type ReportTable } from "../reportModel/index.ts";
import { MAX_LINHAS_RANKING, MAX_ROTULOS_NO_GRAFICO, contarMunicipios, fonteDoIndicador, inteiro, pct, valorComUnidade } from "./apoio.ts";

export function paresDoIndicador(
  reportDataset: ReportDataset,
  indicator: IndicatorMetadata,
): Array<{ municipio: ReportMunicipio; valor: number }> {
  const pares: Array<{ municipio: ReportMunicipio; valor: number }> = [];
  for (const municipio of reportDataset.analiticos) {
    const valor = municipio.indicadores[indicator.id];
    if (valor === null) continue;
    if (indicator.logScale && valor <= 0) continue;
    pares.push({ municipio, valor });
  }
  return pares;
}

export function pontosDaDispersao(
  pares: ReadonlyArray<{ municipio: ReportMunicipio; valor: number }>,
): ReportScatterPoint[] {
  const porVotos = [...pares].sort((a, b) => b.municipio.votos - a.municipio.votos);
  const destacados = new Set(
    porVotos.slice(0, MAX_ROTULOS_NO_GRAFICO).map((par) => par.municipio.ibgeCode),
  );
  return pares.map((par) => ({
    label: par.municipio.nome,
    x: par.valor,
    y: par.municipio.percentualValidos as number,
    weight: par.municipio.eleitorado,
    callout: destacados.has(par.municipio.ibgeCode),
  }));
}

const MINIMO_PARA_CAIXA = 8;

type Grupos = NonNullable<IndicatorAnalysis["grupos"]>;
type BaseDoGrafico = Pick<ReportChart, "subtitle" | "description" | "source">;

const EIXO_DOS_GRUPOS = {
  label: "Percentual dos votos válidos",
  unit: "%",
  decimals: 1,
};

function ladosDoCorte(reportDataset: ReportDataset, indicator: IndicatorMetadata, corte: number) {
  const pares = paresDoIndicador(reportDataset, indicator);
  const percentual = (par: { municipio: ReportMunicipio }) => par.municipio.percentualValidos as number;
  return {
    acima: pares.filter((par) => par.valor >= corte).map(percentual),
    abaixo: pares.filter((par) => par.valor < corte).map(percentual),
  };
}

function baseDoGraficoDeGrupos(item: IndicatorAnalysis, grupos: Grupos): BaseDoGrafico {
  const [statsAcima, statsAbaixo] = grupos.grupos;
  const corte = valorComUnidade(grupos.corte, item.indicator);
  const diferenca =
    grupos.diferencaMediana === null
      ? "A diferença entre as medianas não pôde ser calculada."
      : `A diferença entre as medianas dos dois grupos é de ${formatDecimal(grupos.diferencaMediana)} ponto(s) percentual(is).`;
  return {
    subtitle: `Corte na mediana do indicador: ${corte} · indicador de ${item.compatibilidade.indicatorYear}`,
    description:
      `${grupos.criterio} ` +
      `Mediana do percentual dos válidos: ${pct(statsAcima.medianaPctValidos)} nos ${contarMunicipios(statsAcima.municipios)} com o indicador igual ou acima da mediana e ` +
      `${pct(statsAbaixo.medianaPctValidos)} nos ${contarMunicipios(statsAbaixo.municipios)} abaixo dela. ${diferenca}`,
    source: fonteDoIndicador(item.indicator),
  };
}

function graficoDeCaixas(
  base: BaseDoGrafico,
  indicator: IndicatorMetadata,
  grupos: Grupos,
  lados: { acima: number[]; abaixo: number[] },
): ReportChart {
  const [statsAcima, statsAbaixo] = grupos.grupos;
  const series: ReportBoxSeries[] = [
    {
      label: "Indicador igual ou acima da mediana",
      note: `${contarMunicipios(statsAcima.municipios)}`,
      values: lados.acima,
      step: 1,
    },
    {
      label: "Indicador abaixo da mediana",
      note: `${contarMunicipios(statsAbaixo.municipios)}`,
      values: lados.abaixo,
      step: 0,
    },
  ];
  return {
    ...base,
    id: `grupos-${indicator.id}`,
    title: `Distribuição do desempenho nos dois grupos de ${indicator.metric.label.toLowerCase()}`,
    legend: [
      {
        label: "metade central da distribuição, com a mediana no traço claro",
        kind: "caixaMediana",
        step: 1,
      },
      { label: "grupo abaixo da mediana do indicador", kind: "caixa", step: 0 },
      { label: "municípios distantes da caixa", kind: "ponto", step: 2 },
    ],
    spec: { kind: "boxplot", series, axis: EIXO_DOS_GRUPOS },
  };
}

function graficoDeMedianas(base: BaseDoGrafico, indicator: IndicatorMetadata, grupos: Grupos): ReportChart {
  const [statsAcima, statsAbaixo] = grupos.grupos;
  const items: ReportBarItem[] = [
    {
      label: "Indicador igual ou acima da mediana",
      note: `${contarMunicipios(statsAcima.municipios)}`,
      value: statsAcima.medianaPctValidos,
      step: 1,
    },
    {
      label: "Indicador abaixo da mediana",
      note: `${contarMunicipios(statsAbaixo.municipios)}`,
      value: statsAbaixo.medianaPctValidos,
      step: 0,
    },
  ];
  return {
    ...base,
    id: `grupos-${indicator.id}`,
    title: `Mediana do desempenho nos dois grupos de ${indicator.metric.label.toLowerCase()}`,
    legend: [
      { label: "mediana do grupo, em % dos válidos", kind: "barra", step: 1 },
    ],
    description: `${base.description} Com menos de ${MINIMO_PARA_CAIXA} municípios em um dos lados, o gráfico compara as medianas em vez de desenhar a distribuição.`,
    spec: { kind: "barras", items, axis: { ...EIXO_DOS_GRUPOS, min: 0 } },
  };
}

function graficoDeGrupos(
  item: IndicatorAnalysis,
  reportDataset: ReportDataset,
): ReportChart | null {
  const grupos = item.grupos;
  if (!grupos) return null;
  const lados = ladosDoCorte(reportDataset, item.indicator, grupos.corte);
  const base = baseDoGraficoDeGrupos(item, grupos);
  return lados.acima.length >= MINIMO_PARA_CAIXA && lados.abaixo.length >= MINIMO_PARA_CAIXA
    ? graficoDeCaixas(base, item.indicator, grupos, lados)
    : graficoDeMedianas(base, item.indicator, grupos);
}

function graficoDeQuadrantes(item: IndicatorAnalysis): ReportChart | null {
  if (!item.quadrantes) return null;
  const indicator = item.indicator;
  const quadrantes = item.quadrantes;
  return {
    id: `quadrantes-${indicator.id}`,
    title: "Quatro grupos formados pelo cruzamento das medianas",
    subtitle:
      `Mediana de ${indicator.metric.label.toLowerCase()}: ${valorComUnidade(quadrantes.medianaIndicador, indicator)} · ` +
      `mediana do percentual dos válidos: ${formatPercent(quadrantes.medianaPercentualValidos)}`,
    legend: [
      { label: "contagem de municípios no grupo", kind: "caixa", cinza: true },
    ],
    description:
      `${quadrantes.criterio} Os nomes descrevem o corte que forma cada grupo; o que fazer com cada um é decisão de quem lê, não do relatório.`,
    source: fonteDoIndicador(indicator),
    plotHeight: 98,
    spec: {
      kind: "quadrantes",
      medianaX: quadrantes.medianaIndicador,
      medianaY: quadrantes.medianaPercentualValidos,
      x: {
        label: indicator.metric.label,
        unit: indicator.metric.unit,
      },
      y: { label: "Percentual dos válidos", unit: "%" },
      cells: quadrantes.quadrantes.map((quadrante) => ({
        label: quadrante.label,
        count: quadrante.municipios,
        items: quadrante.exemplos.map((exemplo) => exemplo.nome),
        limite: quadrante.limiteExemplos,
        xAcima: quadrante.id.startsWith("indicadorAcima"),
        yAcima: quadrante.id.endsWith("VotacaoAcima"),
      })),
    },
  };
}

type ColunaDoIndicador = ReportTable["columns"][number];

function colunaDoIndicador(indicator: IndicatorMetadata): ColunaDoIndicador {
  const metric = indicator.metric;
  return {
    header: columnHeaderWithUnit(metric.label, metric.unit),
    ...columnFormatFromMetric(metric.valueFormat),
  };
}

function tabelaDeAtipicos(item: IndicatorAnalysis): ReportTable {
  return {
    id: `destaques-${item.indicator.id}`,
    title: "Municípios que mais se afastam da tendência",
    subtitle:
      "Distância vertical até a reta de tendência, em desvios padrão dos resíduos.",
    columns: [
      { header: "Município", format: "texto" },
      colunaDoIndicador(item.indicator),
      { header: "% dos válidos apurado", format: "percentual", decimals: 2 },
      { header: "% descrito pela tendência", format: "percentual", decimals: 2 },
      { header: "Resíduo padronizado", format: "decimal", decimals: 2 },
      { header: "Sentido", format: "texto" },
    ],
    rows: item.atipicos.municipios
      .slice(0, MAX_LINHAS_RANKING)
      .map((municipio) => [
        municipio.nome,
        municipio.valorIndicador,
        municipio.percentualValidos,
        municipio.esperado,
        municipio.residuoPadronizado,
        municipio.sentido,
      ]),
    notes: [
      item.atipicos.criterio,
      "“Atípico” aqui significa apenas distância da tendência do conjunto; não é erro de apuração nem sinal de nada por si só.",
    ],
    source: fonteDoIndicador(item.indicator),
  };
}

function tabelaDeExtremos(item: IndicatorAnalysis, reportDataset: ReportDataset): ReportTable {
  const indicator = item.indicator;
  const pares = paresDoIndicador(reportDataset, indicator).sort(
    (a, b) => b.valor - a.valor,
  );
  const extremos = [...pares.slice(0, 3), ...pares.slice(-3)].filter(
    (par, indice, lista) =>
      lista.findIndex(
        (outro) => outro.municipio.ibgeCode === par.municipio.ibgeCode,
      ) === indice,
  );
  return {
    id: `destaques-${indicator.id}`,
    title: "Municípios nos extremos do indicador",
    subtitle:
      "Nenhum município se afasta da tendência além do corte declarado; a tabela mostra as pontas do indicador.",
    columns: [
      { header: "Município", format: "texto" },
      colunaDoIndicador(indicator),
      { header: "% dos válidos", format: "percentual", decimals: 2 },
      { header: "Votos", format: "inteiro" },
    ],
    rows: extremos.map((par) => [
      par.municipio.nome,
      par.valor,
      par.municipio.percentualValidos,
      par.municipio.votos,
    ]),
    notes: [
      "Três municípios com os maiores valores do indicador e três com os menores, entre os que entraram no cruzamento.",
    ],
    source: fonteDoIndicador(indicator),
  };
}

function tabelaDeDestaques(
  item: IndicatorAnalysis,
  reportDataset: ReportDataset,
): ReportTable {
  return item.atipicos.municipios.length > 0
    ? tabelaDeAtipicos(item)
    : tabelaDeExtremos(item, reportDataset);
}

function graficoDeDispersao(
  item: IndicatorAnalysis,
  reportDataset: ReportDataset,
  semValor: number,
): ReportChart {
  const indicator = item.indicator;
  const metric = indicator.metric;
  return {
    id: `dispersao-${indicator.id}`,
    title: `Percentual dos válidos por ${metric.label.toLowerCase()}`,
    subtitle:
      `Um ponto por município · ${contarMunicipios(item.correlacao.n)} no cruzamento · ` +
      `${indicator.logScale ? "eixo do indicador em escala logarítmica (distribuição assimétrica)" : "eixo do indicador em escala linear"} · ` +
      `indicador de ${metric.referenceYear}, votação de ${reportDataset.electionYear}`,
    legend: [
      { label: "município (tamanho do ponto = eleitorado)", kind: "ponto", step: 0 },
      { label: "reta de tendência (mínimos quadrados)", kind: "linha", step: 2 },
    ],
    description:
      `Cada ponto é um município: a posição horizontal é o valor do indicador, a vertical é o percentual dos válidos, e o tamanho é o eleitorado — para não confundir uma capital com um distrito. ` +
      `A reta é a tendência do conjunto, não uma previsão para nenhum município. A leitura do que essa nuvem mostra está logo abaixo, em “Leitura”.`,
    semDado: {
      count: semValor,
      label: `municípios com percentual dos válidos apurado, mas sem valor de ${metric.label.toLowerCase()}`,
    },
    source: fonteDoIndicador(indicator),
    plotHeight: 58,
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

function blocosDeAbertura(
  item: IndicatorAnalysis,
  reportDataset: ReportDataset,
  semValor: number,
): ReportBlock[] {
  const indicator = item.indicator;
  const metric = indicator.metric;
  return [
    { kind: "paragrafo", text: metric.description },
    {
      kind: "campos",
      colunas: 3,
      items: [
        { label: "Fonte", value: metric.sourceLabel },
        { label: "Ano de referência", value: String(metric.referenceYear) },
        { label: "Municípios analisados", value: inteiro(item.correlacao.n) },
        { label: "Municípios sem dado", value: inteiro(semValor) },
        { label: "Denominador", value: indicator.denominator },
        { label: "Faixa esperada", value: indicator.expectedRange },
      ],
    },
    { kind: "grafico", chart: graficoDeDispersao(item, reportDataset, semValor) },
    { kind: "subtitulo", text: "Leitura" },
    { kind: "paragrafo", text: item.interpretacao },
  ];
}

export function secaoIndicador(
  item: IndicatorAnalysis,
  reportDataset: ReportDataset,
): ReportSection {
  const indicator = item.indicator;
  const metric = indicator.metric;
  const disponibilidade = reportDataset.indicadores.find(
    (candidato) => candidato.id === indicator.id,
  );
  const semValor = disponibilidade?.semValor ?? item.correlacao.semPar;
  const blocks = blocosDeAbertura(item, reportDataset, semValor);

  blocks.push({
    kind: "aviso",
    title: "Limitação metodológica",
    text: `${indicator.limitation} Cálculo: ${indicator.method}`,
  });
  if (item.compatibilidade.notice) {
    blocks.push({
      kind: "aviso",
      title: "Compatibilidade temporal",
      text: item.compatibilidade.notice,
    });
  }

  const grupos = graficoDeGrupos(item, reportDataset);
  if (grupos) blocks.push({ kind: "grafico", chart: grupos });

  blocks.push({ kind: "tabela", table: tabelaDeDestaques(item, reportDataset) });

  if (item.destaque) {
    const quadrantes = graficoDeQuadrantes(item);
    if (quadrantes) blocks.push({ kind: "grafico", chart: quadrantes });
  }

  return {
    id: `indicador-${indicator.id}`,
    title: item.destaque
      ? `Análise em destaque — ${metric.label}`
      : metric.label,
    subtitle: item.destaque
      ? "Indicador selecionado na tela quando o relatório foi gerado. O destaque muda a ordem e o detalhe; não muda o conteúdo do documento."
      : undefined,
    startsNewPage: true,
    blocks,
  };
}

