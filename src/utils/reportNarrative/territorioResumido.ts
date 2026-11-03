/**
 * Território e concentração da versão RESUMIDA numa seção só: a leitura PRINCIPAL do
 * território (percentual dos válidos, a métrica dos cruzamentos), a curva acumulada, os
 * três cortes e um ranking; as outras leituras e rankings são da completa, e o texto diz
 * isso. A tira tem 32 mm: é UMA distribuição, não uma grade de painéis (nos 44 mm por
 * linha dos pequenos múltiplos sobrava branco). Sem quebra de folha forçada: o conteúdo
 * flui e o renderizador só quebra ANTES de um gráfico que não caiba inteiro.
 */
import { mediana, type ReportAnalysis } from "../reportAnalysis/index.ts";
import type { ReportDataset } from "../reportDataset.ts";
import type { ReportChart, ReportSection, ReportSource, ReportTable } from "../reportModel/index.ts";
import { MAX_LINHAS_RANKING, contarMunicipios, pct, tabelaRanking } from "./apoio.ts";
import { cartoesDosCortes, marcosDaCurva, pontosDoPareto } from "./concentracao.ts";

type Entrada = {
  reportDataset: ReportDataset;
  analysis: ReportAnalysis;
  fonteEleitoral: ReportSource;
};

function graficoDoDesempenhoRelativo({ reportDataset, fonteEleitoral }: Entrada): ReportChart {
  const municipios = reportDataset.municipios;
  const percentuais = municipios
    .map((municipio) => municipio.percentualValidos)
    .filter((valor): valor is number => valor !== null);
  return {
    id: "resumido-desempenho-relativo",
    title: "Desempenho relativo entre os municípios",
    subtitle: `${reportDataset.electionYear} · percentual dos votos válidos do município que foram da candidatura · ${contarMunicipios(percentuais.length)} com denominador apurado`,
    legend: [
      {
        label: "metade central dos municípios, com a mediana no traço claro",
        kind: "caixaMediana",
        step: 0,
      },
      { label: "um ponto por município", kind: "ponto", step: 2 },
    ],
    description:
      `A caixa marca a metade central dos municípios e o traço claro é a mediana, de ${pct(mediana(percentuais))} dos válidos; cada ponto é um município. ` +
      "Esta é a métrica eleitoral principal do relatório, e é a que todos os cruzamentos usam. " +
      "As outras três leituras do território — volume em votos, importância de cada município para a campanha e competitividade — estão na versão completa.",
    semDado: {
      count: municipios.length - percentuais.length,
      label: "municípios sem total de votos válidos apurado",
    },
    source: fonteEleitoral,
    plotHeight: 32,
    spec: {
      kind: "multiplos",
      colunas: 1,
      panels: [
        {
          title: "Percentual dos votos válidos",
          subtitle: "um ponto por município, do menor ao maior",
          semDado: municipios.length - percentuais.length,
          spec: {
            kind: "tira",
            values: percentuais,
            axis: { label: "% dos válidos", unit: "%", decimals: 1 },
          },
        },
      ],
    },
  };
}

function graficoDePareto({ reportDataset, analysis, fonteEleitoral }: Entrada): ReportChart {
  const { concentracao } = analysis;
  return {
    id: "resumido-concentracao-pareto",
    title: "Curva acumulada dos votos (Pareto)",
    subtitle: `${reportDataset.electionYear} · ${contarMunicipios(concentracao.municipios)} com voto apurado · ambas as séries em % do mesmo total de votos`,
    legend: [
      { label: "% dos votos do município", kind: "barra", step: 0 },
      { label: "% acumulado", kind: "linha", step: 1 },
      { label: "marcos anotados", kind: "ponto", step: 2 },
    ],
    description:
      "Os municípios entram do mais votado ao menos votado; a linha soma a participação de cada um até chegar a 100%. " +
      (concentracao.municipiosParaMetade === null
        ? "Sem votos apurados no recorte, não há curva acumulada."
        : `${contarMunicipios(concentracao.municipiosParaMetade)} reúnem metade dos votos do pleito.`),
    source: fonteEleitoral,
    plotHeight: 44,
    spec: {
      kind: "pareto",
      points: pontosDoPareto(concentracao),
      marcos: marcosDaCurva(concentracao),
      axis: { label: "Participação nos votos", unit: "% dos votos", decimals: 0 },
    },
  };
}

function tabelaDasMaioresVotacoes({ analysis, fonteEleitoral }: Entrada): ReportTable {
  const { concentracao } = analysis;
  return tabelaRanking({
    id: "resumido-ranking-votos",
    title: "Maiores votações em números absolutos",
    subtitle:
      "Volume: onde saiu mais voto, independentemente do tamanho da cidade.",
    columns: [
      { header: "Posição", format: "numero" },
      { header: "Município", format: "texto" },
      { header: "Votos", format: "inteiro" },
      { header: "% dos votos da candidatura", format: "percentual", decimals: 2 },
      { header: "% acumulado", format: "percentual", decimals: 2 },
    ],
    rows: concentracao.pontos.slice(0, MAX_LINHAS_RANKING).map((ponto) => [
      ponto.posicao,
      ponto.nome,
      ponto.votos,
      ponto.participacaoPct,
      ponto.acumuladoPct,
    ]),
    notes: [
      "Muito voto absoluto costuma acompanhar cidade grande: desempenho relativo é a leitura de cima, não esta.",
      "Os rankings de desempenho relativo e de competitividade estão na versão completa.",
    ],
    source: fonteEleitoral,
    totalDisponivel: concentracao.municipios,
  });
}

export function secaoTerritorioResumida(input: Entrada): ReportSection {
  const { concentracao } = input.analysis;
  return {
    id: "territorio-concentracao-resumido",
    title: "Território e concentração",
    subtitle:
      "A leitura principal do território e o quanto do resultado veio de poucas cidades.",
    startsNewPage: false,
    blocks: [
      { kind: "grafico", chart: graficoDoDesempenhoRelativo(input) },
      { kind: "grafico", chart: graficoDePareto(input) },
      { kind: "cartoes", colunas: 3, items: cartoesDosCortes(concentracao) },
      { kind: "tabela", table: tabelaDasMaioresVotacoes(input) },
      { kind: "paragrafo", text: concentracao.criterio, tone: "suave" },
    ],
  };
}
